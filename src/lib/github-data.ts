// 构建时 GitHub 数据抓取（仅在 astro build 的服务端执行，不会进入访客浏览器）
// - 令牌从环境变量 GITHUB_DATA_TOKEN 读取（Actions 里配置为仓库 Secret，前端不可见）
// - 抓取结果在构建阶段直接写入页面，访客端零 GitHub 请求，与限流彻底无关
// - 抓取失败时优雅降级（返回 null/空），构建不会失败，等待下一次定时构建自动恢复

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
  /** 该语言涉及的公开仓库数量（仅总语言统计时会填） */
  repos?: number;
}

export interface PullRequest {
  number: number;
  title: string;
  url: string;
  merged: boolean;
  /** PR 当前状态：open=待审，closed=已关闭（配合 merged=false 即被拒绝） */
  state?: 'open' | 'closed';
  createdAt?: string;
  closedAt?: string;
  mergedAt?: string;
}

/** 自动收录的上游仓库：站长在其上提过 PR，且仓库 star 数达到门槛 */
export interface UpstreamRepo {
  repo: string;
  stars: number;
  prs: PullRequest[];
}

export interface GhStats {
  starsEarned: number | null;
  commits: number | null;
  prs: number | null;
  mergedPrs: number | null;
  issues: number | null;
  reviews: number | null;
  languages: LangStat[];
  /** 自动收录的上游仓库（按 star 降序），无需在 contributions.ts 里手动登记 */
  upstreamRepos: UpstreamRepo[];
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
  upstreamRepos: [],
  upstreamStars: {},
  ownStars: {},
};

// 拉取令牌可访问的全部仓库：自有 + 协作者 + 组织成员仓库，含私有仓库
// 需要令牌带 repo 权限；失败时回落到公开的自有仓库列表，避免整块数据降级
async function fetchAccessibleRepos(): Promise<any[]> {
  const all: any[] = [];
  for (let page = 1; page <= 5; page++) {
    const r = await gh<any[]>(
      `/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member&visibility=all`,
    );
    if (!Array.isArray(r)) break;
    all.push(...r);
    if (r.length < 100) break;
  }
  if (all.length) return all;
  return (await gh<any[]>(`/users/${USER}/repos?per_page=100&sort=updated`)) ?? [];
}

let ghStatsCache: Promise<GhStats> | null = null;

export function fetchGhStats(): Promise<GhStats> {
  if (!ghStatsCache) ghStatsCache = loadGhStats();
  return ghStatsCache;
}

async function loadGhStats(): Promise<GhStats> {
  const userRepos = await fetchAccessibleRepos();
  if (!userRepos.length) return EMPTY; // 抓取失败：本轮构建降级，下一次定时构建自动恢复

  const isOwner = (r: any) => String(r.owner?.login ?? '').toLowerCase() === USER.toLowerCase();
  // 计入总 star 的仓库：自有 + 作为协作者有写权限的（不含 fork，含私有）
  const mine = userRepos.filter((r) => !r.fork && (isOwner(r) || r.permissions?.push));
  const ownStars: Record<string, number> = {};
  let starsEarned = 0;
  for (const r of mine) {
    if (isOwner(r)) ownStars[r.name] = r.stargazers_count ?? 0;
    starsEarned += r.stargazers_count ?? 0;
  }

  // 语言占比：只统计公开的自有仓库（沿用旧口径），按各仓库 languages 字节求和（串行，避免瞬时并发）
  const langRepos = userRepos.filter((r) => !r.fork && isOwner(r) && !r.private);
  const langBytes: Record<string, number> = {};
  const langRepoCount: Record<string, number> = {};
  for (const r of langRepos) {
    const langs = await gh<Record<string, number>>(`/repos/${r.full_name}/languages`);
    if (!langs) continue;
    for (const [name, bytes] of Object.entries(langs)) {
      langBytes[name] = (langBytes[name] ?? 0) + bytes;
      if (bytes > 0) langRepoCount[name] = (langRepoCount[name] ?? 0) + 1;
    }
  }
  const languages: LangStat[] = Object.entries(langBytes)
    .map(([name, bytes]) => ({ name, bytes, repos: langRepoCount[name] ?? 0 }))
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

  // 上游高星仓库自动收录：一次搜索取回站长的全部 PR，按仓库聚合后筛掉自有仓库，
  // 再按仓库 star 数过门槛（不逐个仓库搜索，省下搜索接口配额）
  const upstreamRepos = await fetchUpstreamRepos();

  return {
    starsEarned,
    commits,
    prs,
    mergedPrs,
    issues,
    reviews,
    languages,
    upstreamRepos,
    upstreamStars: {},
    ownStars,
  };
}

/** 上游仓库收录门槛：低于这个 star 数的小项目不上贡献页（自有仓库另有作品页） */
export const UPSTREAM_MIN_STARS = 1000;

// 站长的全部 PR（分页取，最多 3 页 = 300 条，足够覆盖）
async function fetchAllPrRefs(): Promise<{ repo: string; pr: PullRequest }[]> {
  const out: { repo: string; pr: PullRequest }[] = [];
  for (let page = 1; page <= 3; page++) {
    const r = await gh<{ items: any[] }>(
      `/search/issues?per_page=100&page=${page}&sort=created&q=${encodeURIComponent(
        `type:pr author:${USER}`,
      )}`,
    );
    const items = r?.items ?? [];
    for (const i of items) {
      out.push({
        repo: String(i.repository_url ?? '').replace(`${API}/repos/`, ''),
        pr: {
          number: i.number,
          title: i.title,
          url: i.html_url,
          merged: !!(i.pull_request?.merged_at),
          state: i.state === 'open' ? 'open' : 'closed',
          createdAt: typeof i.created_at === 'string' ? i.created_at : undefined,
          closedAt: typeof i.closed_at === 'string' ? i.closed_at : undefined,
          mergedAt:
            typeof i.pull_request?.merged_at === 'string' ? i.pull_request.merged_at : undefined,
        },
      });
    }
    if (items.length < 100) break;
    await delay(1000); // 搜索接口限流较紧，翻页之间留间隔
  }
  return out;
}

// 自动挑出「站长提过 PR 且 star ≥ 门槛」的上游仓库，按 star 降序
export async function fetchUpstreamRepos(): Promise<UpstreamRepo[]> {
  const refs = await fetchAllPrRefs();
  const byRepo = new Map<string, PullRequest[]>();
  for (const { repo, pr } of refs) {
    // 自有仓库归作品页展示，不重复上贡献页
    if (!repo || repo.startsWith(`${USER}/`)) continue;
    const list = byRepo.get(repo) ?? [];
    list.push(pr);
    byRepo.set(repo, list);
  }

  const out: UpstreamRepo[] = [];
  for (const [repo, prs] of byRepo) {
    const info = await gh<{ stargazers_count: number; private?: boolean }>(`/repos/${repo}`);
    // 私有仓库不上公开的贡献页
    if (!info || info.private) continue;
    const stars = info.stargazers_count ?? 0;
    if (stars < UPSTREAM_MIN_STARS) continue;
    out.push({ repo, stars, prs });
  }
  return out.sort((a, b) => b.stars - a.stars);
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

// ---------- 作品页：单仓库 / 合集仓库的构建时统计（Array 零访客请求） ----------

export interface RepoContributor {
  login: string;
  contributions: number;
  /** GitHub 原始头像地址（只用于构建时下载缓存） */
  avatarUrl?: string;
  /** 本地缓存后的头像路径；下载失败为 null，前端用首字母兜底 */
  avatar?: string | null;
}

export interface WorkRepoStats {
  stars: number;
  forks: number;
  commits: number | null;
  prs: number | null;
  mergedPrs: number | null;
  issues: number | null;
  openIssues: number | null;
  releases: number | null;
  latestRelease: { tag: string; date: string } | null;
  pushedAt: string | null;
  createdAt: string | null;
  languages: LangStat[];
  contributors: RepoContributor[];
  /** 最近 12 周每周提交数；接口失败时为 null，卡片隐藏提交脉冲 */
  weeks: number[] | null;
}

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let idx = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (idx < items.length) {
        const i = idx++;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}

// GitHub 部分 REST 统计接口首次请求返回 202（后台计算中），稍等重试并校验返回形状
async function ghJsonRetry<T>(
  path: string,
  valid: (v: unknown) => boolean,
  attempts = 3,
): Promise<T | null> {
  for (let i = 0; i < attempts; i++) {
    const r = await gh<unknown>(path);
    if (r !== null && valid(r)) return r as T;
    if (i < attempts - 1) await delay(900);
  }
  return null;
}

/**
 * 批量抓取作品仓库的完整统计。一次 GraphQL 查询拿仓库本体数据与语言，
 * 再并发补 contributors 与最近 12 周 participation；单个仓库失败不影响其他仓库。
 */
export async function fetchWorkRepoStats(
  repoNames: readonly string[],
): Promise<Record<string, WorkRepoStats | null>> {
  const names = [...new Set(repoNames)];
  const out: Record<string, WorkRepoStats | null> = {};
  if (!names.length) return out;

  const fields = `
    stargazerCount
    forkCount
    pushedAt
    createdAt
    releases { totalCount }
    latestRelease { tagName publishedAt }
    issues { totalCount }
    openIssues: issues(states: OPEN) { totalCount }
    pullRequests { totalCount }
    mergedPrs: pullRequests(states: MERGED) { totalCount }
    languages(first: 50) { edges { size node { name } } }
    defaultBranchRef { target { ... on Commit { history { totalCount } } } }
  `;
  const aliases = names
    .map((name, i) => `r${i}: repository(owner: ${JSON.stringify(USER)}, name: ${JSON.stringify(name)}) { ${fields} }`)
    .join('\n');
  const data = await ghGraphQL<Record<string, any>>(`query {\n${aliases}\n}`, {});
  const indexByName = new Map(names.map((name, i) => [name, i]));

  const rows = await mapLimit(names, 4, async (name) => {
    const node = data?.[`r${indexByName.get(name)}`];
    if (!node) return [name, null] as const;
    const [contributorsRaw, weeksRaw] = await Promise.all([
      ghJsonRetry<Array<{ login?: string; contributions?: number; avatar_url?: string }>>(
        `/repos/${USER}/${name}/contributors?per_page=100`,
        (v) => Array.isArray(v),
      ),
      ghJsonRetry<{ all?: number[] }>(
        `/repos/${USER}/${name}/stats/participation`,
        (v) => !!v && typeof v === 'object' && Array.isArray((v as { all?: unknown }).all),
      ),
    ]);
    const contributors: RepoContributor[] = Array.isArray(contributorsRaw)
      ? contributorsRaw
          .filter((c) => c && typeof c.login === 'string')
          .map((c) => ({
            login: c.login!,
            contributions: Number(c.contributions) || 0,
            avatarUrl: typeof c.avatar_url === 'string' ? c.avatar_url : undefined,
          }))
      : [];
    const weeks = weeksRaw?.all
      ? weeksRaw.all.slice(-12).map((n) => Number(n) || 0)
      : null;
    const languages: LangStat[] = (node.languages?.edges ?? [])
      .map((e: any) => ({ name: String(e?.node?.name ?? ''), bytes: Number(e?.size) || 0 }))
      .filter((l: LangStat) => l.name && l.bytes > 0)
      .sort((a: LangStat, b: LangStat) => b.bytes - a.bytes);

    const num = (v: unknown) => (typeof v === 'number' ? v : null);
    const stats: WorkRepoStats = {
      stars: Number(node.stargazerCount) || 0,
      forks: Number(node.forkCount) || 0,
      commits: num(node.defaultBranchRef?.target?.history?.totalCount),
      prs: num(node.pullRequests?.totalCount),
      mergedPrs: num(node.mergedPrs?.totalCount),
      issues: num(node.issues?.totalCount),
      openIssues: num(node.openIssues?.totalCount),
      releases: num(node.releases?.totalCount),
      latestRelease:
        node.latestRelease?.tagName && node.latestRelease?.publishedAt
          ? { tag: String(node.latestRelease.tagName), date: String(node.latestRelease.publishedAt) }
          : null,
      pushedAt: typeof node.pushedAt === 'string' ? node.pushedAt : null,
      createdAt: typeof node.createdAt === 'string' ? node.createdAt : null,
      languages,
      contributors,
      weeks,
    };
    return [name, stats] as const;
  });

  // 贡献者头像本地缓存：只抓作品仓库出现的贡献者，供卡片头像展示；失败保留 null
  const avatarRequests = new Map<string, string>();
  for (const [, stats] of rows) {
    for (const c of stats?.contributors ?? []) {
      if (c.avatarUrl) avatarRequests.set(c.login, c.avatarUrl);
    }
  }
  const avatarMap = await cacheContribAvatars(
    [...avatarRequests].map(([login, avatarUrl]) => ({ login, avatarUrl })),
  );
  for (const [, stats] of rows) {
    for (const c of stats?.contributors ?? []) {
      c.avatar = avatarMap[c.login] ?? null;
    }
  }

  for (const [name, stats] of rows) out[name] = stats;
  return out;
}

// ---------- 贡献页：上游仓库 / 手动仓库的轻量概览（不含 contributors / 活跃度） ----------

export interface RepoOverviewStats {
  stars: number;
  forks: number;
  commits: number | null;
  releases: number | null;
  latestRelease: { tag: string; date: string } | null;
  pushedAt: string | null;
  createdAt: string | null;
  languages: LangStat[];
}

/**
 * 一次 GraphQL 批量拉取多个 owner/name 仓库的概况与语言。
 * 用于贡献页的高星仓库卡片和语言/来源板块，避免对大型上游仓库拉取 contributors。
 */
export async function fetchRepoOverviewStats(
  fullNames: readonly string[],
): Promise<Record<string, RepoOverviewStats | null>> {
  const out: Record<string, RepoOverviewStats | null> = {};
  for (const full of fullNames) out[full] = null;
  const names = [...new Set(fullNames)].filter((n) => n.includes('/'));
  if (!names.length) return out;

  const fields = `
    stargazerCount
    forkCount
    pushedAt
    createdAt
    releases { totalCount }
    latestRelease { tagName publishedAt }
    defaultBranchRef { target { ... on Commit { history { totalCount } } } }
    languages(first: 50) { edges { size node { name } } }
  `;
  const aliases = names
    .map((full, i) => {
      const [owner, name] = full.split('/');
      return `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${fields} }`;
    })
    .join('\n');
  const data = await ghGraphQL<Record<string, any>>(`query {\n${aliases}\n}`, {});
  names.forEach((full, i) => {
    const node = data?.[`r${i}`];
    if (!node) return;
    const languages: LangStat[] = (node.languages?.edges ?? [])
      .map((e: any) => ({ name: String(e?.node?.name ?? ''), bytes: Number(e?.size) || 0 }))
      .filter((l: LangStat) => l.name && l.bytes > 0)
      .sort((a: LangStat, b: LangStat) => b.bytes - a.bytes);
    out[full] = {
      stars: Number(node.stargazerCount) || 0,
      forks: Number(node.forkCount) || 0,
      commits:
        typeof node.defaultBranchRef?.target?.history?.totalCount === 'number'
          ? node.defaultBranchRef.target.history.totalCount
          : null,
      releases: typeof node.releases?.totalCount === 'number' ? node.releases.totalCount : null,
      latestRelease:
        node.latestRelease?.tagName && node.latestRelease?.publishedAt
          ? { tag: String(node.latestRelease.tagName), date: String(node.latestRelease.publishedAt) }
          : null,
      pushedAt: typeof node.pushedAt === 'string' ? node.pushedAt : null,
      createdAt: typeof node.createdAt === 'string' ? node.createdAt : null,
      languages,
    };
  });
  return out;
}

// ---------- 贡献页：高星仓库所属组织的头像缓存（构建时落盘到本地） ----------

function isImageBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 100) return false;
  // PNG / JPEG / WebP
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return true;
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return true;
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return true;
  return false;
}

async function downloadImage(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'woju-blog-build' },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      const buf = new Uint8Array(await res.arrayBuffer());
      if (isImageBytes(buf)) return buf;
    }
  } catch {
    /* 本机代理证书场景走 curl 兜底 */
  }
  try {
    const buf = execFileSync(
      'curl',
      ['-fsSL', '--max-time', '15', '-A', 'woju-blog-build', url],
      { maxBuffer: 5 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const arr = new Uint8Array(buf);
    if (isImageBytes(arr)) return arr;
  } catch {
    /* 网络失败 */
  }
  return null;
}

function storeCachedImage(subdir: string, file: string, bytes: Uint8Array | null): string | null {
  const publicDir = join(process.cwd(), 'public', subdir);
  const distDir = join(process.cwd(), 'dist', subdir);
  const pubPath = join(publicDir, file);
  const distPath = join(distDir, file);
  mkdirSync(publicDir, { recursive: true });
  if (bytes) {
    writeFileSync(pubPath, bytes);
    try {
      mkdirSync(distDir, { recursive: true });
      writeFileSync(distPath, bytes);
    } catch {
      /* dist 写入失败时仍可由 public 正常拷贝 */
    }
    return `/${subdir}/${file}`;
  }
  if (existsSync(pubPath)) {
    try {
      mkdirSync(distDir, { recursive: true });
      writeFileSync(distPath, readFileSync(pubPath));
    } catch {
      /* 忽略 */
    }
    return `/${subdir}/${file}`;
  }
  return null;
}

/**
 * 抓取 GitHub 组织头像到 public/contrib-logos（并同步写入构建中的 dist），
 * 页面只引用本地路径；下载失败沿用已有缓存，仍缺失时调用方使用首字母兜底。
 */
export async function cacheContribLogos(
  owners: readonly string[],
): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  for (const owner of [...new Set(owners.map((o) => o.trim()).filter(Boolean))]) {
    const safe = owner.replace(/[^a-zA-Z0-9._-]/g, '_');
    const url = `https://github.com/${encodeURIComponent(owner)}.png?size=96`;
    const bytes = await downloadImage(url);
    out[owner] = storeCachedImage('contrib-logos', `${safe}.png`, bytes);
  }
  return out;
}

function withAvatarSize(url: string, size = 64): string {
  try {
    const u = new URL(url);
    u.searchParams.set('s', String(size));
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * 抓取作品页贡献者头像到 public/contrib-avatars（同样落盘本地），
 * key 为 GitHub login；失败时返回 null，卡片使用首字母兜底。
 * 头像只用于 22px 小圆，请求 64px 版本即可，避免把 460px 大图拉进产物。
 */
export async function cacheContribAvatars(
  entries: readonly { login: string; avatarUrl?: string | null }[],
): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!entry.login || seen.has(entry.login)) continue;
    seen.add(entry.login);
    const safe = entry.login.replace(/[^a-zA-Z0-9._-]/g, '_');
    const url = entry.avatarUrl?.trim()
      ? withAvatarSize(entry.avatarUrl.trim(), 64)
      : `https://github.com/${encodeURIComponent(entry.login)}.png?size=64`;
    const bytes = await downloadImage(url);
    out[entry.login] = storeCachedImage('contrib-avatars', `${safe}.png`, bytes);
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
