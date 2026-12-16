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
  return { title, socialTitle: String(doc.title || title), headline: String(doc.title || title), desc, image, url,
    date: doc.publishedAt ? new Date(doc.publishedAt).toISOString() : undefined,
    modified: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    author: Array.isArray(doc.authors) ? doc.authors.join(", ") : undefined,
    body: [doc.summary || doc.content || "", ...(doc.entries || []).map((e: any) => e.content || "")].join("\n"),
    categoryName: "Live updates" };
}