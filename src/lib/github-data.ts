// 构建时 GitHub 数据抓取（仅在 astro build 的服务端执行，不会进入访客浏览器）
// - 令牌从环境变量 GITHUB_DATA_TOKEN 读取（Actions 里配置为仓库 Secret，前端不可见）
// - 抓取结果在构建阶段直接写入页面，访客端零 GitHub 请求，与限流彻底无关
// - 抓取失败时优雅降级（返回 null/空），构建不会失败，等待下一次定时构建自动恢复

import { execFileSync } from 'node:child_process';

const API = 'https://api.github.com';
const GRAPHQL = 'https://api.github.com/graphql';
const USER = 'Wojusensei';

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

function ghHeaders(): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/vnd.github+json' };
  const token = (import.meta.env.GITHUB_DATA_TOKEN as string | undefined) || '';
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

// 本机代理会替换 TLS 证书，Node 原生 fetch 不认其 CA；curl 走系统信任库，作网络层兜底
function ghCurl<T = any>(path: string): T | null {
  try {
    const headerArgs = Object.entries(ghHeaders()).flatMap(([k, v]) => ['-H', `${k}: ${v}`]);
    const out = execFileSync(
      'curl',
      ['-fsSL', '--max-time', '20', ...headerArgs, `${API}${path}`],
      { maxBuffer: 20 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    return JSON.parse(out.toString('utf8')) as T;
  } catch {
    return null;
  }
}

async function gh<T = any>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${API}${path}`, { headers: ghHeaders() });
    if (!r.ok) return null; // 4xx/5xx 不重试 curl，直接降级
    return (await r.json()) as T;
  } catch {
    return ghCurl<T>(path); // 仅网络层异常（如本机代理证书）才兜底
  }
}

async function searchCount(query: string): Promise<number | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await gh<{ total_count: number }>(
      `/search/issues?per_page=1&q=${encodeURIComponent(query)}`,
    );
    if (r) return r.total_count;
    if (attempt === 0) await delay(700); // 被限流时稍等重试一次
  }
  return null;
}

export interface LangStat {
  name: string;
  bytes: number;
  others?: boolean;
}

export interface PullRequest {
  number: number;
  title: string;
  url: string;
  merged: boolean;
  /** PR 当前状态：open=待审，closed=已关闭（配合 merged=false 即被拒绝） */
  state?: 'open' | 'closed';
}

export interface GhStats {
  starsEarned: number | null;
  commits: number | null;
  prs: number | null;
  mergedPrs: number | null;
  issues: number | null;
  reviews: number | null;
  languages: LangStat[];
  /** 各上游仓库里本站长的 PR 列表，key 为 owner/name */
  repoPrs: Record<string, PullRequest[]>;
  /** 上游高星仓库本体星数，key 为 owner/name */
  upstreamStars: Record<string, number>;
  /** 自有仓库星数，key 为仓库短名 */
  ownStars: Record<string, number>;
}

const EMPTY: GhStats = {
  starsEarned: null,
  commits: null,
  prs: null,
  mergedPrs: null,
  issues: null,
  reviews: null,
  languages: [],
  repoPrs: {},
  upstreamStars: {},
  ownStars: {},
};

export async function fetchGhStats(repoFullNames: readonly string[] = []): Promise<GhStats> {
  const userRepos = await gh<any[]>(`/users/${USER}/repos?per_page=100&sort=updated`);
  if (!userRepos) return EMPTY; // 抓取失败：本轮构建降级，下一次定时构建自动恢复

  const own = userRepos.filter((r) => !r.fork);
  const ownStars: Record<string, number> = {};
  let starsEarned = 0;
  for (const r of own) {
    ownStars[r.name] = r.stargazers_count ?? 0;
    starsEarned += r.stargazers_count ?? 0;
  }

  // 语言占比：按各仓库 languages 字节求和（串行，避免瞬时并发）
  const langBytes: Record<string, number> = {};
  for (const r of own) {
    const langs = await gh<Record<string, number>>(`/repos/${r.full_name}/languages`);
    if (!langs) continue;
    for (const [name, bytes] of Object.entries(langs)) {
      langBytes[name] = (langBytes[name] ?? 0) + bytes;
    }
  }
  const languages: LangStat[] = Object.entries(langBytes)
    .map(([name, bytes]) => ({ name, bytes }))
    .sort((a, b) => b.bytes - a.bytes);

  // 搜索类统计：串行 + 失败重试一次
  const prs = await searchCount(`type:pr author:${USER}`);
  await delay(350);
  const mergedPrs = await searchCount(`type:pr author:${USER} is:merged`);
  await delay(350);
  const issues = await searchCount(`type:issue author:${USER}`);
  await delay(350);
  const reviews = await searchCount(`type:pr reviewed-by:${USER}`);
  await delay(350);
  const commits = await (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await gh<{ total_count: number }>(
        `/search/commits?per_page=1&q=${encodeURIComponent(`author:${USER}`)}`,
      );
      if (r) return r.total_count;
      if (attempt === 0) await delay(700);
    }
    return null;
  })();

  // 各上游仓库的 PR 列表（贡献页按仓库分组展示，逐个仓库搜索）
  const repoPrs: Record<string, PullRequest[]> = {};
  for (const repo of repoFullNames) {
    const r = await gh<{ items: any[] }>(
      `/search/issues?per_page=20&sort=created&q=${encodeURIComponent(
        `type:pr author:${USER} repo:${repo}`,
      )}`,
    );
    repoPrs[repo] = (r?.items ?? []).map((i) => ({
      number: i.number,
      title: i.title,
      url: i.html_url,
      merged: !!(i.pull_request?.merged_at),
      state: i.state === 'open' ? 'open' : 'closed',
    }));
    await delay(350); // 搜索接口限流较紧，串行且间隔
  }

  return {
    starsEarned,
    commits,
    prs,
    mergedPrs,
    issues,
    reviews,
    languages,
    repoPrs,
    upstreamStars: {},
    ownStars,
  };
}

// 上游高星仓库本体星数（如 python/cpython、nonebot/nonebot2）
export async function fetchUpstreamStars(
  fullNames: readonly string[],
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const full of fullNames) {
    const r = await gh<{ stargazers_count: number }>(`/repos/${full}`);
    if (r) out[full] = r.stargazers_count ?? 0;
  }
  return out;
}

// ---------- GitHub 贡献日历（绿色格子工作日志，仅当年） ----------

export interface ContribDay {
  date: string;
  count: number;
}

async function ghGraphQL<T = any>(query: string, variables: Record<string, unknown>): Promise<T | null> {
  try {
    const res = await fetch(GRAPHQL, {
      method: 'POST',
      headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json.data ?? null) as T | null;
  } catch {
    try {
      const headerArgs = Object.entries(ghHeaders()).flatMap(([k, v]) => ['-H', `${k}: ${v}`]);
      const out = execFileSync(
        'curl',
        [
          '-fsSL', '--max-time', '20', '-X', 'POST',
          ...headerArgs, '-H', 'Content-Type: application/json',
          '-d', JSON.stringify({ query, variables }), GRAPHQL,
        ],
        { maxBuffer: 20 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] },
      );
      const json = JSON.parse(out.toString('utf8'));
      return (json.data ?? null) as T | null;
    } catch {
      return null;
    }
  }
}

// 抓取指定年份的贡献日历（扁平为天列表）；失败返回 null，页面自动隐藏该板块
export async function fetchContribCalendar(year: number): Promise<ContribDay[] | null> {
  if (!(import.meta.env.GITHUB_DATA_TOKEN as string | undefined)) return null;
  const data = await ghGraphQL<any>(
    `query($from:DateTime!,$to:DateTime!){user(login:"${USER}"){contributionsCollection(from:$from,to:$to){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`,
    { from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` },
  );
  const weeks = data?.user?.contributionsCollection?.contributionCalendar?.weeks;
  if (!Array.isArray(weeks)) return null;
  return weeks.flatMap((w: any) =>
    (w.contributionDays ?? []).map((d: any) => ({ date: d.date as string, count: d.contributionCount as number })),
  );
}
