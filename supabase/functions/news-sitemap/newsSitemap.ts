const SITE_URL = "https://www.dominicanews.dm";
const NEWS_WINDOW = 48 * 60 * 60 * 1000;
const PAGE_SIZE = 1000;

type NewsItem = {
  slug?: string;
  title?: string;
  status?: string;
  publication_status?: string;
  published_at?: string;
  created_at?: string;
  deletedAt?: unknown;
  deleted_at?: unknown;
};
type ResourceReader = (resource: string, params?: Record<string, string>) => Promise<NewsItem[]>;

export function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export async function fetchAllArticles(read: ResourceReader) {
  const articles: NewsItem[] = [];
  // Advance by the actual response size, even when the API caps each page.
  for (let skip = 0; ; ) {
    const batch = await read("articles", { status: "published", limit: String(PAGE_SIZE), skip: String(skip) });
    if (!Array.isArray(batch)) throw new Error("Invalid article response");
    if (!batch.length) return articles;
    articles.push(...batch);
    skip += batch.length;
  }
}

export function newsEntries(articles: NewsItem[], liveUpdates: NewsItem[], now: number) {
  const seen = new Set<string>();
  return [
    ...articles.filter(a => !a.status || a.status === "published").map(a => ({ item: a, path: "news" })),
    ...liveUpdates.filter(l => l.publication_status === "published").map(l => ({ item: l, path: "live" })),
  ].flatMap(({ item, path }) => {
    if (!item.slug || !item.title?.trim() || item.deletedAt || item.deleted_at) return [];
    // Publication dates never refresh when a live entry is added or edited.
    const date = item.published_at || item.created_at;
    const timestamp = date ? new Date(date).getTime() : NaN;
    if (!Number.isFinite(timestamp) || timestamp < now - NEWS_WINDOW || timestamp > now) return [];
    const url = `${SITE_URL}/${path}/${encodeURIComponent(item.slug)}`;
    if (seen.has(url)) return [];
    seen.add(url);
    return [{ url, title: item.title, timestamp }];
  }).sort((a, b) => b.timestamp - a.timestamp || a.url.localeCompare(b.url));
}

export function buildNewsXml(entries: ReturnType<typeof newsEntries>) {
  const urls = entries.map(entry => `  <url>
    <loc>${escapeXml(entry.url)}</loc>
    <news:news>
      <news:publication>
        <news:name>Dominica News</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${new Date(entry.timestamp).toISOString()}</news:publication_date>
      <news:title>${escapeXml(entry.title)}</news:title>
    </news:news>
  </url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${urls}
</urlset>`;
}

export async function newsSitemapResponse(req: Request, read: ResourceReader, headers: Record<string, string>, now = Date.now()) {
  const pageValue = new URL(req.url).searchParams.get("page");
  if (pageValue !== null && !/^[1-9]\d{0,5}$/.test(pageValue)) {
    return new Response("Invalid sitemap page", { status: 400, headers });
  }
  try {
    const [articles, liveUpdates] = await Promise.all([fetchAllArticles(read), read("liveupdates")]);
    if (!Array.isArray(liveUpdates)) throw new Error("Invalid live coverage response");
    const entries = newsEntries(articles, liveUpdates, now);
    let xml: string;
    if (pageValue !== null) {
      const start = (Number(pageValue) - 1) * PAGE_SIZE;
      if (start >= entries.length && Number(pageValue) !== 1) return new Response("Not found", { status: 404, headers });
      xml = buildNewsXml(entries.slice(start, start + PAGE_SIZE));
    } else if (entries.length > PAGE_SIZE) {
      // Google permits at most 1,000 news entries per sitemap; split rather than drop URLs.
      const pages = Math.ceil(entries.length / PAGE_SIZE);
      xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Array.from({ length: pages }, (_, i) => `  <sitemap><loc>${SITE_URL}/news-sitemap.xml?page=${i + 1}</loc></sitemap>`).join("\n")}
</sitemapindex>`;
    } else {
      xml = buildNewsXml(entries);
    }
    return new Response(xml, { headers: { ...headers, "Content-Type": "application/xml", "Cache-Control": "public, max-age=60, s-maxage=60" } });
  } catch (error) {
    console.error("News sitemap unavailable", error);
    return new Response("News sitemap temporarily unavailable", { status: 503,
      headers: { ...headers, "Cache-Control": "no-store", "Retry-After": "300" } });
  }
}