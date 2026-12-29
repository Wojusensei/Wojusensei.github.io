// 作品卡片视图模型：把构建时抓到的仓库统计整理成单仓库 / 合集卡片可直接渲染的数据。
// 所有相对时间在构建时算好，页面不额外请求 GitHub。

import type { Work, WorkPlugin } from '../data/works';
import type { LangStat, RepoContributor, WorkRepoStats } from './github-data';
import { site } from '../data/site';

export interface WorkLangView {
  name: string;
  pct: number;
  pctText: string;
  color: string;
  others?: boolean;
}

export interface WorkContributorView {
  login: string;
  initial: string;
  className: string;
  contributions: number;
  avatar: string | null;
}

export interface WorkReleaseView {
  tag: string;
  date: string;
}

export interface WorkCardView {
  stars: number | null;
  forks: number | null;
  commits: number | null;
  prs: number | null;
  mergedPrs: number | null;
  issues: number | null;
  openIssues: number | null;
  releases: number | null;
  latestRelease: WorkReleaseView | null;
  pushedAt: string | null;
  pushedDate: string | null;
  updatedZh: string | null;
  updatedEn: string | null;
  startedLabel: string | null;
  languages: WorkLangView[];
  contributors: WorkContributorView[];
  contributorCount: number | null;
  weeks: number[] | null;
  weeksTotal: number | null;
  weeksMax: number | null;
  /** 合集里全部仓库语言完全一致时，填仓库数量；否则为 null */
  langSameCount: number | null;
}

export interface WorkPluginView {
  repo: string;
  name: string;
  desc: string;
  descEn: string;
  url: string;
  stars: number | null;
  commits: number | null;
}

export interface WorkCollectionView {
  card: WorkCardView;
  plugins: WorkPluginView[];
  pluginCount: number;
}

const LANG_COLORS: Record<string, string> = {
  TypeScript: '#8fb0ff',
  JavaScript: '#f0d264',
  Python: '#f2cd60',
  Rust: '#ff9e9e',
  CSS: '#b48cff',
  HTML: '#ffb87f',
  Shell: '#5fd4c4',
  Go: '#7fd1ff',
  Kotlin: '#c9a3ff',
  Java: '#e0a3c4',
  C: '#9aa7bf',
  'C++': '#a3b8ff',
  'C#': '#8fd1a0',
  Makefile: '#d1c07f',
  Dockerfile: '#8fd1e8',
  SCSS: '#e0a3c4',
  Vue: '#7fd1a0',
};

const LANG_PALETTE = [
  '#8fb0ff', '#ff9e9e', '#b48cff', '#5fd4c4', '#f2cd60',
  '#7fd1ff', '#9aa7bf', '#c9a3ff', '#7fd1a0', '#ffb87f',
  '#e0a3c4', '#a3b8ff', '#8fd1e8', '#d1c07f',
];

function colorForLang(name: string): string {
  if (LANG_COLORS[name]) return LANG_COLORS[name]!;
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return LANG_PALETTE[hash % LANG_PALETTE.length]!;
}

function formatPct(pct: number): string {
  if (pct >= 99.995) return '100%';
  if (pct > 0 && pct < 0.01) return '<0.01%';
  return `${pct.toFixed(2)}%`;
}

export function buildLanguages(entries: LangStat[]): WorkLangView[] {
  const total = entries.reduce((sum, l) => sum + l.bytes, 0);
  if (!total) return [];
  return entries.map((l) => {
    const pct = (l.bytes / total) * 100;
    return {
      name: l.name,
      pct,
      pctText: formatPct(pct),
      color: colorForLang(l.name),
    };
  });
}

/**
 * 贡献页高星仓库语言太多时收缩展示：超过 max 项时取前 max-1 项 + 其他。
 * 项目本身（作品页）仍用 buildLanguages 展示全部语言。
 */
export function buildCompactLanguages(entries: LangStat[], max = 6): WorkLangView[] {
  const sorted = [...entries].sort((a, b) => b.bytes - a.bytes);
  if (sorted.length <= max) return buildLanguages(sorted);
  const top = sorted.slice(0, max - 1);
  const restBytes = sorted.slice(max - 1).reduce((sum, l) => sum + l.bytes, 0);
  const views = buildLanguages([...top, { name: '__others__', bytes: restBytes }]);
  const last = views[views.length - 1];
  if (last) {
    last.name = 'others';
    last.others = true;
    last.color = '#9aa7bf';
  }
  return views;
}

function mergeLanguages(lists: LangStat[][]): LangStat[] {
  const byName = new Map<string, number>();
  for (const list of lists) {
    for (const l of list) byName.set(l.name, (byName.get(l.name) ?? 0) + l.bytes);
  }
  return [...byName.entries()]
    .map(([name, bytes]) => ({ name, bytes }))
    .sort((a, b) => b.bytes - a.bytes);
}

function mergeContributors(lists: RepoContributor[][]): RepoContributor[] {
  const byLogin = new Map<string, RepoContributor>();
  for (const list of lists) {
    for (const c of list) {
      const key = c.login.toLowerCase();
      const cur = byLogin.get(key);
      if (cur) {
        cur.contributions += c.contributions;
        cur.avatar ??= c.avatar;
        cur.avatarUrl ??= c.avatarUrl;
      } else byLogin.set(key, { ...c });
    }
  }
  return [...byLogin.values()].sort((a, b) => b.contributions - a.contributions);
}

function contributorViews(list: RepoContributor[]): { top: WorkContributorView[]; count: number } {
  const sorted = [...list].sort((a, b) => b.contributions - a.contributions);
  return {
    top: sorted.slice(0, 3).map((c, i) => ({
      login: c.login,
      initial: c.login.replace(/\[bot\]$/i, '').charAt(0).toUpperCase() || '?',
      className: `wc-av-${(i % 3) + 1}`,
      contributions: c.contributions,
      avatar: c.avatar ?? null,
    })),
    count: sorted.length,
  };
}

// 用上海日期算“今天”与提交日期差，避免 CI 的 UTC 日期把凌晨的 4 天前算成 3 天前
const SHANGHAI_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function relativeUpdated(iso: string): { zh: string; en: string; date: string } {
  const now = SHANGHAI_DATE.format(new Date());
  const date = iso.slice(0, 10);
  const a = Date.parse(`${now}T00:00:00Z`);
  const b = Date.parse(`${date}T00:00:00Z`);
  const days = Number.isNaN(b) ? 0 : Math.max(0, Math.round((a - b) / 86400000));
  if (days === 0) return { zh: '今天更新', en: 'Updated today', date };
  if (days === 1) return { zh: '昨天更新', en: 'Updated yesterday', date };
  if (days < 30) return { zh: `${days} 天前更新`, en: `Updated ${days} days ago`, date };
  const months = Math.floor(days / 30);
  if (months < 12) {
    return {
      zh: `${months} 个月前更新`,
      en: `Updated ${months} month${months > 1 ? 's' : ''} ago`,
      date,
    };
  }
  const years = Math.floor(days / 365);
  return {
    zh: `${years} 年前更新`,
    en: `Updated ${years} year${years > 1 ? 's' : ''} ago`,
    date,
  };
}

function emptyCard(fallbackStars: number | null): WorkCardView {
  return {
    stars: fallbackStars,
    forks: null,
    commits: null,
    prs: null,
    mergedPrs: null,
    issues: null,
    openIssues: null,
    releases: null,
    latestRelease: null,
    pushedAt: null,
    pushedDate: null,
    updatedZh: null,
    updatedEn: null,
    startedLabel: null,
    languages: [],
    contributors: [],
    contributorCount: null,
    weeks: null,
    weeksTotal: null,
    weeksMax: null,
    langSameCount: null,
  };
}

const sumOrNull = (values: Array<number | null | undefined>): number | null => {
  const nums = values.filter((v): v is number => typeof v === 'number');
  return nums.length ? nums.reduce((a, b) => a + b, 0) : null;
};

export function workRepos(work: Work): string[] {
  if (work.plugins?.length) return work.plugins.map((p) => p.repo);
  return work.repos ?? [work.repo];
}

export function buildRepoCard(
  work: Work,
  stats: WorkRepoStats | null,
  fallbackStars: number | null,
): WorkCardView {
  if (!stats) return emptyCard(fallbackStars);
  const updated = stats.pushedAt ? relativeUpdated(stats.pushedAt) : null;
  const contributors = contributorViews(stats.contributors);
  const weeks = stats.weeks && stats.weeks.length === 12 ? stats.weeks : null;
  return {
    stars: stats.stars || fallbackStars,
    forks: stats.forks,
    commits: stats.commits,
    prs: stats.prs,
    mergedPrs: stats.mergedPrs,
    issues: stats.issues,
    openIssues: stats.openIssues,
    releases: stats.releases,
    latestRelease: stats.latestRelease
      ? { tag: stats.latestRelease.tag, date: stats.latestRelease.date.slice(0, 10) }
      : null,
    pushedAt: stats.pushedAt,
    pushedDate: updated?.date ?? null,
    updatedZh: updated?.zh ?? null,
    updatedEn: updated?.en ?? null,
    startedLabel: stats.createdAt ? stats.createdAt.slice(0, 7) : null,
    languages: buildLanguages(stats.languages),
    contributors: contributors.top,
    contributorCount: contributors.count || null,
    weeks,
    weeksTotal: weeks ? weeks.reduce((a, b) => a + b, 0) : null,
    weeksMax: weeks ? Math.max(0, ...weeks) : null,
    langSameCount: null,
  };
}

export function buildCollectionCard(
  work: Work,
  statsMap: Record<string, WorkRepoStats | null>,
  fallbackStars: number | null,
): WorkCollectionView {
  const defs: WorkPlugin[] =
    work.plugins ??
    workRepos(work).map((repo) => ({ repo, name: repo, desc: '', descEn: '' }));

  const plugins: WorkPluginView[] = defs.map((p) => {
    const s = statsMap[p.repo] ?? null;
    return {
      repo: p.repo,
      name: p.name,
      desc: p.desc,
      descEn: p.descEn,
      url: `${site.socials.github}/${p.repo}`,
      stars: s?.stars ?? null,
      commits: s?.commits ?? null,
    };
  });

  const statsList = defs
    .map((p) => statsMap[p.repo])
    .filter((s): s is WorkRepoStats => !!s);
  if (!statsList.length) {
    return { card: emptyCard(fallbackStars), plugins, pluginCount: plugins.length };
  }

  const mergedLangs = mergeLanguages(statsList.map((s) => s.languages));
  const languages = buildLanguages(mergedLangs);
  const contributors = contributorViews(mergeContributors(statsList.map((s) => s.contributors)));

  const pushedAt =
    statsList
      .map((s) => s.pushedAt)
      .filter((v): v is string => !!v)
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
  const updated = pushedAt ? relativeUpdated(pushedAt) : null;
  const createdAt =
    statsList
      .map((s) => s.createdAt)
      .filter((v): v is string => !!v)
      .sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
  const latestRelease =
    statsList
      .map((s) => s.latestRelease)
      .filter((v): v is { tag: string; date: string } => !!v)
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0] ?? null;

  const card: WorkCardView = {
    stars: sumOrNull(statsList.map((s) => s.stars)) ?? fallbackStars,
    forks: sumOrNull(statsList.map((s) => s.forks)),
    commits: sumOrNull(statsList.map((s) => s.commits)),
    prs: sumOrNull(statsList.map((s) => s.prs)),
    mergedPrs: sumOrNull(statsList.map((s) => s.mergedPrs)),
    issues: sumOrNull(statsList.map((s) => s.issues)),
    openIssues: sumOrNull(statsList.map((s) => s.openIssues)),
    releases: sumOrNull(statsList.map((s) => s.releases)),
    latestRelease: latestRelease
      ? { tag: latestRelease.tag, date: latestRelease.date.slice(0, 10) }
      : null,
    pushedAt,
    pushedDate: updated?.date ?? null,
    updatedZh: updated?.zh ?? null,
    updatedEn: updated?.en ?? null,
    startedLabel: createdAt ? createdAt.slice(0, 7) : null,
    languages,
    contributors: contributors.top,
    contributorCount: contributors.count || null,
    weeks: null,
    weeksTotal: null,
    weeksMax: null,
    langSameCount:
      statsList.length === defs.length &&
      statsList.every((s) => s.languages.length > 0) &&
      mergedLangs.length === 1
        ? defs.length
        : null,
  };

  return { card, plugins, pluginCount: plugins.length };
}
