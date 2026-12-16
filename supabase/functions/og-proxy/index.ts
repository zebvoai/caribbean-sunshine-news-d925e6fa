import { MongoClient, ObjectId } from "npm:mongodb@6";
import { liveMetadata } from "./liveMetadata.ts";

const DB_NAME = "test";
let cachedClient: MongoClient | null = null;

async function getDb() {
  if (!cachedClient) {
    const uri = Deno.env.get("MONGODB_URI");
    if (!uri) throw new Error("MONGODB_URI is not configured");
    cachedClient = new MongoClient(uri);
    await cachedClient.connect();
  }
  return cachedClient.db(DB_NAME);
}

const SITE_NAME = "Dominica News";
const SITE_URL = "https://www.dominicanews.dm";
const DEFAULT_IMAGE = `${SITE_URL}/og-image.jpg`;
const DEFAULT_DESC =
  "Stay updated with the latest Dominica news, breaking stories, politics, business, and Caribbean updates. Trusted source for accurate and timely news.";

/** Keep "<title> | Dominica News" within ~60 chars (44 + 16-char suffix). */
function seoTitle(t: string): string {
  const s = t.trim();
  if (s.length <= 44) return s;
  const cut = s.slice(0, 44);
  const sp = cut.lastIndexOf(" ");
  return (sp > 28 ? cut.slice(0, sp) : cut).replace(/[\s,:;\-–]+$/, "") + "…";
}

function esc(s: unknown): string {
  const str = String(s ?? "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveOgImage(url: string | null | undefined): string {
  if (!url || url.startsWith("data:")) return DEFAULT_IMAGE;
  return url;
}

function isTemporarySocialCdn(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return hostname.includes("fbcdn.net") || hostname.includes("cdninstagram.com");
  } catch {
    return false;
  }
}

function getReliableOgImage(url: string | null | undefined): string {
  const resolved = resolveOgImage(url);
  if (resolved === DEFAULT_IMAGE) return resolved;
  if (isTemporarySocialCdn(resolved)) return DEFAULT_IMAGE;
  return resolved;
}

/** Strip HTML tags and return plain text */
function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/** Convert basic HTML to readable paragraphs for crawlers */
function htmlToReadable(html: string): string {
  // Preserve paragraph structure
  let result = html
    .replace(/<\/p>/gi, "</p>\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/h[1-6]>/gi, "</h>\n")
    .replace(/<\/li>/gi, "</li>\n")
    .replace(/<\/blockquote>/gi, "</blockquote>\n");

  // Strip remaining tags
  result = result.replace(/<[^>]+>/g, "");

  // Clean up whitespace
  result = result
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${esc(line)}</p>`)
    .join("\n");

  return result;
}

function buildHtml(m: {
  title: string;
  socialTitle?: string;
  desc: string;
  image: string;
  url: string;
  date?: string;
  author?: string;
  body?: string;
  categoryName?: string;
  isBreaking?: boolean;
  headline?: string;
  modified?: string;
  structuredData?: Record<string, unknown>;
}): string {
  const wordCount = m.body ? stripHtml(m.body).split(/\s+/).filter(Boolean).length : 0;
  const readableBody = m.body ? htmlToReadable(m.body) : "";

  // Build JSON-LD structured data
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    mainEntityOfPage: { "@type": "WebPage", "@id": m.url },
    headline: m.headline || m.title.replace(` | ${SITE_NAME}`, ""),
    description: m.desc,
    image: m.image ? [m.image] : [],
    datePublished: m.date,
    dateModified: m.modified || m.date,
    wordCount,
    articleSection: m.categoryName || "News",
    author: m.author
      ? { "@type": "Person", name: m.author }
      : { "@type": "Organization", name: SITE_NAME },
    publisher: {
      "@type": "NewsMediaOrganization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/favicon.svg`,
        width: 180,
        height: 180,
      },
    },
    url: m.url,
    isAccessibleForFree: true,
    inLanguage: "en",
  };
  if (m.isBreaking) {
    jsonLd.genre = "Breaking News";
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${esc(m.title)}</title>
<meta name="description" content="${esc(m.desc)}"/>
<link rel="canonical" href="${esc(m.url)}"/>
<meta property="og:type" content="article"/>
<meta property="og:site_name" content="${SITE_NAME}"/>
<meta property="og:title" content="${esc(m.socialTitle || m.headline || m.title)}"/>
<meta property="og:description" content="${esc(m.desc)}"/>
<meta property="og:image" content="${esc(m.image)}"/>
<meta property="og:image:secure_url" content="${esc(m.image)}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta property="og:url" content="${esc(m.url)}"/>
${m.date ? `<meta property="article:published_time" content="${esc(m.date)}"/>` : ""}
${m.author ? `<meta property="article:author" content="${esc(m.author)}"/>` : ""}
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:site" content="@Dominicanewsdm"/>
<meta name="twitter:title" content="${esc(m.socialTitle || m.headline || m.title)}"/>
<meta name="twitter:description" content="${esc(m.desc)}"/>
<meta name="twitter:image" content="${esc(m.image)}"/>
<script type="application/ld+json">${JSON.stringify(m.structuredData || jsonLd).replace(/</g, "\\u003c")}</script>
</head>
<body>
<header>
<h1>${esc(m.headline || m.title.replace(` | ${SITE_NAME}`, ""))}</h1>
${m.author ? `<p>By ${esc(m.author)}</p>` : ""}
${m.date ? `<time datetime="${esc(m.date)}">${new Date(m.date).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</time>` : ""}
${m.categoryName ? `<p>Category: ${esc(m.categoryName)}</p>` : ""}
</header>
${m.image !== DEFAULT_IMAGE ? `<img src="${esc(m.image)}" alt="${esc(m.title)}" width="1200" height="630"/>` : ""}
<article>
${m.desc ? `<p><strong>${esc(m.desc)}</strong></p>` : ""}
${readableBody}
</article>
<footer>
<p>&copy; ${new Date().getFullYear()} ${SITE_NAME}. <a href="${SITE_URL}">${SITE_URL}</a></p>
</footer>
</body>
</html>`;
}

const HOME_TITLE = "Dominica News: Latest & Breaking News in Dominica";
const HOME_DESC =
  "Dominica News is the leading independent newsroom in Dominica, with breaking news, politics, business, sports, weather and Caribbean updates every day.";

// Prepared homepage for crawlers that don't run JavaScript: real headlines and links.
async function homeResponse(): Promise<Response> {
  const headers = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, s-maxage=300, max-age=60" };
  let items = "";
  let listLd: unknown[] = [];
  try {
    const db = await getDb();
    const docs = await db.collection("articles")
      .find(
        { status: "published", $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] },
        { projection: { title: 1, slug: 1, excerpt: 1, publishedAt: 1 } },
      )
      .sort({ publishedAt: -1 })
      .limit(40)
      .toArray();
    items = docs.map((d) => {
      const url = `${SITE_URL}/news/${encodeURIComponent(String(d.slug))}`;
      const date = d.publishedAt ? new Date(d.publishedAt).toISOString() : "";
      return `<li><article><h3><a href="${esc(url)}">${esc(d.title)}</a></h3>${date ? `<time datetime="${date}">${date.slice(0, 10)}</time>` : ""}${d.excerpt ? `<p>${esc(d.excerpt)}</p>` : ""}</article></li>`;
    }).join("\n");
    listLd = docs.map((d, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE_URL}/news/${d.slug}`, name: d.title }));
  } catch (e) {
    console.error("og-proxy home error:", e);
  }
  const ld = { "@context": "https://schema.org", "@type": "ItemList", name: "Latest News", itemListElement: listLd };
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${HOME_TITLE}</title>
<meta name="description" content="${HOME_DESC}"/>
<meta name="robots" content="index, follow, max-image-preview:large"/>
<link rel="canonical" href="${SITE_URL}/"/>
<link rel="alternate" type="application/rss+xml" title="Dominica News RSS Feed" href="${SITE_URL}/rss.xml"/>
<meta property="og:type" content="website"/>
<meta property="og:site_name" content="${SITE_NAME}"/>
<meta property="og:title" content="${HOME_TITLE}"/>
<meta property="og:description" content="${HOME_DESC}"/>
<meta property="og:image" content="${DEFAULT_IMAGE}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta property="og:url" content="${SITE_URL}/"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:site" content="@Dominicanewsdm"/>
<meta name="twitter:title" content="${HOME_TITLE}"/>
<meta name="twitter:description" content="${HOME_DESC}"/>
<meta name="twitter:image" content="${DEFAULT_IMAGE}"/>
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body>
<header><h1>Dominica News - Latest &amp; Breaking News from Dominica</h1><p>${HOME_DESC}</p></header>
<main><h2>Latest News</h2><ul>
${items}
</ul></main>
<footer><nav><a href="${SITE_URL}/feed">News Feed</a> <a href="${SITE_URL}/authors">Our Reporters</a> <a href="${SITE_URL}/page/about">About</a> <a href="${SITE_URL}/page/editorial-policy">Editorial Policy</a></nav>
<p>&copy; ${new Date().getFullYear()} ${SITE_NAME}</p></footer>
</body>
</html>`;
  return new Response(html, { status: 200, headers });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  const params = new URL(req.url).searchParams;
  if (params.get("page") === "home") return homeResponse();
  const slug = params.get("slug");
  if (!slug) return new Response("Missing slug", { status: 400 });

  const pageUrl = `${SITE_URL}/news/${slug}`;

  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "public, s-maxage=300, max-age=60",
  };

  try {
    const db = await getDb();
    if (params.get("page") === "live") {
      const live = await db.collection("liveupdates").findOne({
        slug, status: "published", $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
      });
      if (!live) return new Response(
        `<!doctype html><html><head><title>Live coverage not found</title><meta name="robots" content="noindex, follow"></head><body><h1>Live coverage not found</h1></body></html>`,
        { status: 404, headers: { ...headers, "Cache-Control": "no-store" } },
      );
      const metadata = liveMetadata(live, SITE_URL);
      return new Response(buildHtml({ ...metadata, title: `${seoTitle(metadata.title)} | ${SITE_NAME}` }), {
        status: 200, headers,
      });
    }
    const doc = await db.collection("articles").findOne(
      { slug, status: "published", $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] },
      {
        projection: {
          title: 1, excerpt: 1, body: 1, content: 1,
          featuredImage: 1, cover_image_url: 1,
          seo: 1, publishedAt: 1, updatedAt: 1, updated_at: 1, author: 1,
          category: 1, categories: 1,
          is_breaking: 1, isBreaking: 1,
        },
      }
    );

    console.log("og-proxy lookup:", slug, "found:", !!doc);
    if (!doc) {
      // Unknown article: tell crawlers it's gone (real 404, not a soft 404)
      return new Response(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page Not Found | ${SITE_NAME}</title><meta name="robots" content="noindex, follow"></head><body><h1>Page not found</h1><p><a href="${SITE_URL}/">Back to Dominica News</a></p></body></html>`,
        { status: 404, headers: { ...headers, "Cache-Control": "no-store" } }
      );
    }

    // Raw values: escaped at HTML interpolation, JSON-serialized for schema.
    const fullTitle = String(doc.seo?.metaTitle || doc.title || SITE_NAME);
    const title = seoTitle(fullTitle);
    const desc = String(doc.seo?.metaDescription || doc.excerpt || DEFAULT_DESC);
    const ogImage = getReliableOgImage(doc.featuredImage || doc.cover_image_url);
    const articleBody = doc.body || doc.content || "";
    const categoryName = doc.categories?.name || doc.category || "";

    let authorName = "";
    if (doc.author) {
      try {
        const a = await db.collection("authors").findOne({ _id: new ObjectId(String(doc.author)) });
        if (a) authorName = a.name || a.full_name || "";
      } catch {
        /* skip */
      }
    }

    return new Response(
      buildHtml({
        title: `${title} | ${SITE_NAME}`,
        socialTitle: String(doc.title || fullTitle),
        headline: String(doc.title || fullTitle),
        desc,
        image: ogImage,
        url: pageUrl,
        date: doc.publishedAt ? new Date(doc.publishedAt).toISOString() : undefined,
        modified: (doc.updatedAt || doc.updated_at) ? new Date(doc.updatedAt || doc.updated_at).toISOString() : undefined,
        author: authorName || undefined,
        body: articleBody,
        categoryName,
        isBreaking: doc.is_breaking || doc.isBreaking || false,
      }),
      { status: 200, headers }
    );
  } catch (err) {
    console.error("og-proxy error:", err);
    return new Response("Temporarily unavailable", {
      status: 503,
      headers: { "Retry-After": "300", "Cache-Control": "no-store" },
    });
  }
});
