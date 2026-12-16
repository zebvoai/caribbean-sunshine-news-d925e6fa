function isoDate(value: unknown): string | undefined {
  if (!value) return undefined;
  const date = new Date(value as string);
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}

function plainText(value: unknown): string {
  return String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/** Public live-blog metadata; fragments share the coverage preview, not private drafts. */
export function liveMetadata(doc: Record<string, any>, siteUrl: string) {
  const url = `${siteUrl}/live/${encodeURIComponent(doc.slug)}`;
  const title = String(doc.seo?.metaTitle || doc.title || "Live updates");
  const desc = String(doc.seo?.metaDescription || doc.excerpt || doc.summary || "Follow the latest live updates from Dominica News.")
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  const rawImage = doc.featuredImage || doc.entries?.find((e: any) => e.image_url || e.imageUrl)?.image_url
    || doc.entries?.find((e: any) => e.imageUrl)?.imageUrl;
  let image = `${siteUrl}/og-image.jpg`;
  if (rawImage) {
    try {
      const parsed = new URL(rawImage, siteUrl);
      if (["https:", "http:"].includes(parsed.protocol)) {
        const marker = "/storage/v1/object/public/";
        if (parsed.pathname.includes(marker)) {
          parsed.pathname = parsed.pathname.replace(marker, "/storage/v1/render/image/public/");
          parsed.search = new URLSearchParams({ width: "1200", height: "630", resize: "cover", quality: "75" }).toString();
        }
        image = parsed.href;
      }
    } catch { /* retain the site image for invalid URLs */ }
  }
  const date = isoDate(doc.publishedAt);
  const modified = isoDate(doc.updatedAt) || date;
  const publisher = {
    "@type": "NewsMediaOrganization", name: "Dominica News", url: siteUrl,
    logo: { "@type": "ImageObject", url: `${siteUrl}/favicon.svg` },
  };
  const authors = Array.isArray(doc.authors) && doc.authors.length
    ? doc.authors.map((name: string) => ({ "@type": "Person", name }))
    : [{ "@type": "Organization", name: "Dominica News" }];
  const entries = Array.isArray(doc.entries) ? doc.entries : [];
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "LiveBlogPosting",
    "@id": `${url}#liveblog`,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    headline: String(doc.title || title), description: desc, url, image: [image],
    datePublished: date, dateModified: modified,
    coverageStartTime: date,
    ...(doc.isLive === false ? { coverageEndTime: isoDate(doc.endedAt) || modified } : {}),
    author: authors, publisher, inLanguage: "en", isAccessibleForFree: true,
    liveBlogUpdate: entries.map((entry: Record<string, any>) => {
      const text = plainText(entry.content);
      const heading = String(entry.content || "").match(/^\s*<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);
      const entryUrl = entry.id ? `${url}#update-${encodeURIComponent(entry.id)}` : url;
      const photos = Array.isArray(entry.images) ? entry.images.map((photo: any) => photo.url).filter(Boolean)
        : [entry.imageUrl || entry.image_url].filter(Boolean);
      return {
        "@type": "BlogPosting", "@id": entryUrl, url: entryUrl,
        headline: plainText(entry.title || heading?.[1] || text).slice(0, 200),
        articleBody: text,
        datePublished: isoDate(entry.createdAt || entry.created_at),
        dateModified: isoDate(entry.updatedAt || entry.createdAt || entry.created_at),
        author: entry.authorName || entry.author_name
          ? { "@type": "Person", name: entry.authorName || entry.author_name } : authors,
        ...(photos.length ? { image: photos } : {}), publisher,
      };
    }).sort((a, b) => (b.datePublished || "").localeCompare(a.datePublished || "")),
  };
  return { title, socialTitle: String(doc.title || title), headline: String(doc.title || title), desc, image, url,
    date, modified, structuredData,
    author: Array.isArray(doc.authors) ? doc.authors.join(", ") : undefined,
    body: [doc.summary || doc.content || "", ...(doc.entries || []).map((e: any) => e.content || "")].join("\n"),
    categoryName: "Live updates" };
}