// 贡献页视图模型：PR 时间线（仅高星上游仓库）与高星仓库卡片数据。

import type { PullRequest, RepoOverviewStats, UpstreamRepo } from './github-data';
import { buildCompactLanguages, type WorkLangView } from './works';

export type PrStatus = 'merged' | 'open' | 'closed';

export interface TimelineItem {
  repo: string;
  number: number;
  title: string;
  url: string;
  status: PrStatus;
  /** 展示用日期：已合并取合并日，未合并关闭取关闭日，待审取创建日 */
  date: string;
  createdAt: string;
}

export interface TimelineView {
  items: TimelineItem[];
  counts: { all: number; merged: number; open: number; closed: number };
  repoCount: number;
  firstPrDate: string;
  firstMerged: TimelineItem | null;
  latestMerged: TimelineItem | null;
}

export function prStatus(pr: PullRequest): PrStatus {
  if (pr.merged) return 'merged';
  return pr.state === 'closed' ? 'closed' : 'open';
}

export function prDate(pr: PullRequest): string {
  const status = prStatus(pr);
  const raw =
    status === 'merged'
      ? pr.mergedAt ?? pr.closedAt ?? pr.createdAt
      : status === 'closed'
        ? pr.closedAt ?? pr.createdAt
        : pr.createdAt;
  return raw ? raw.slice(0, 10) : '';
}

function toTimelineItem(repo: string, pr: PullRequest): TimelineItem {
  return {
    repo,
    number: pr.number,
    title: pr.title,
    url: pr.url,
    status: prStatus(pr),
    date: prDate(pr),
    createdAt: pr.createdAt ? pr.createdAt.slice(0, 10) : '',
  };
}

export function buildTimeline(upstreamRepos: readonly UpstreamRepo[]): TimelineView {
  const items = upstreamRepos.flatMap((r) => r.prs.map((pr) => toTimelineItem(r.repo, pr)));
  items.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.number - a.number);

  const merged = items.filter((i) => i.status === 'merged');
  const firstPrDate = items.reduce((min, i) => {
    const d = i.createdAt || i.date;
    if (!d) return min;
    return !min || d < min ? d : min;
  }, '');
  const firstMerged = merged.reduce<TimelineItem | null>(
    (min, i) => (!min || (i.date && i.date < min.date) ? i : min),
    null,
  );
  const latestMerged = merged.reduce<TimelineItem | null>(
    (max, i) => (!max || (i.date && i.date > max.date) ? i : max),
    null,
  );

  return {
    items,
    counts: {
      all: items.length,
      merged: merged.length,
      open: items.filter((i) => i.status === 'open').length,
      closed: items.filter((i) => i.status === 'closed').length,
    },
    repoCount: new Set(items.map((i) => i.repo)).size,
    firstPrDate,
    firstMerged,
    latestMerged,
  };
}

export interface ContribPluginView {
  repo: string;
  name: string;
  url: string;
  stars: number | null;
}

export interface ContribRepoCardView {
  repo: string;
  owner: string;
  name: string;
  logo: string | null;
  url: string;
  note: string;
  noteEn: string;
  stars: number | null;
  forks: number | null;
  commits: number | null;
  releases: number | null;
  latestRelease: { tag: string; date: string } | null;
  languages: WorkLangView[];
  myPrs: number;
  merged: number;
  open: number;
  closed: number;
  mergeRate: number | null;
  latestPrDate: string | null;
  prs: TimelineItem[];
  plugins: ContribPluginView[];
  pluginCount: number;
  pluginStarTotal: number | null;
}

export function buildContribCard(input: {
  repo: string;
  note: string;
  noteEn: string;
  prs?: readonly PullRequest[];
  overview: RepoOverviewStats | null;
  fallbackStars: number | null;
  logo?: string | null;
  plugins?: readonly ContribPluginView[];
}): ContribRepoCardView {
  const prs = input.prs ?? [];
  const prItems = prs.map((pr) => toTimelineItem(input.repo, pr));
  prItems.sort(
    (a, b) =>
      (b.createdAt || b.date).localeCompare(a.createdAt || a.date) || b.number - a.number,
  );
  const merged = prItems.filter((p) => p.status === 'merged').length;
  const open = prItems.filter((p) => p.status === 'open').length;
  const closed = prItems.filter((p) => p.status === 'closed').length;
  const latestPrDate = prItems.reduce((max, p) => {
    const d = p.createdAt || p.date;
    return d > max ? d : max;
  }, '');
  const plugins = input.plugins ?? [];
  const pluginStars = plugins
    .map((p) => p.stars)
    .filter((v): v is number => typeof v === 'number');

  return {
    repo: input.repo,
    owner: input.repo.split('/')[0] ?? input.repo,
    name: input.repo.split('/').pop() ?? input.repo,
    logo: input.logo ?? null,
    url: `https://github.com/${input.repo}`,
    note: input.note,
    noteEn: input.noteEn,
    stars: input.overview?.stars ?? input.fallbackStars,
    forks: input.overview?.forks ?? null,
    commits: input.overview?.commits ?? null,
    releases: input.overview?.releases ?? null,
    latestRelease: input.overview?.latestRelease ?? null,
    languages: buildCompactLanguages(input.overview?.languages ?? [], 6),
    myPrs: prItems.length,
    merged,
    open,
    closed,
    mergeRate: prItems.length ? Math.round((merged / prItems.length) * 100) : null,
    latestPrDate: latestPrDate || null,
    prs: prItems,
    plugins: [...plugins],
    pluginCount: plugins.length,
    pluginStarTotal: pluginStars.length ? pluginStars.reduce((a, b) => a + b, 0) : null,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
