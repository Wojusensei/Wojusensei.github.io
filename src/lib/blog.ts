// 博客公共小工具
// 阅读时长估算：中英混合按去空白后 400 字符/分钟，至少 1 分钟
export function readingMinutes(body: string | undefined): number {
  if (!body) return 1;
  return Math.max(1, Math.round(body.replace(/\s/g, '').length / 400));
}

// 博客统一排序：置顶在前，其余按日期倒序（博客列表与终端文章编号共用）
export function sortBlogPosts<T extends { data: { date: Date; tags?: string[] } }>(posts: T[]): T[] {
  const pinned = (p: T) => (p.data.tags?.includes('置顶') ? 1 : 0);
  return [...posts].sort((a, b) => {
    const pa = pinned(a);
    const pb = pinned(b);
    if (pa !== pb) return pb - pa;
    return b.data.date.valueOf() - a.data.date.valueOf();
  });
}
