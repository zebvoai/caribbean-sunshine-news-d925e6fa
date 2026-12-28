type DatedNews = { published_at: string | null; created_at?: string | null };

export function newsTimestamp(item: DatedNews): number {
  const time = Date.parse(item.published_at || item.created_at || "");
  return Number.isFinite(time) ? time : 0;
}

/** Keep older coverage behind article pages that have not been loaded yet. */
export function mergeHomeNews<T extends { newsTimestamp: number }>(
  articles: T[], coverage: T[], hasMoreArticles: boolean, oldestLoadedArticle: number,
): T[] {
  const eligibleCoverage = hasMoreArticles
    ? coverage.filter((item) => item.newsTimestamp >= oldestLoadedArticle)
    : coverage;
  return [...articles, ...eligibleCoverage].sort((a, b) => b.newsTimestamp - a.newsTimestamp);
}