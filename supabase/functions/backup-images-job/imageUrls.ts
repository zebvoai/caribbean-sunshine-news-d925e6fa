/** Web addresses of a story's photos: its cover plus every <img> in the body. Inline data and non-web values are skipped. */
export function extractImageUrls(cover: unknown, body: unknown): string[] {
  const found: string[] = [];
  const add = (value: unknown) => {
    if (typeof value !== "string") return;
    const url = value.trim().replace(/&amp;/g, "&");
    if (/^https?:\/\//i.test(url) && !found.includes(url)) found.push(url);
  };
  add(cover);
  if (typeof body === "string") {
    const re = /<img[^>]+src=["']([^"']+)["']/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(body))) add(m[1]);
  }
  return found;
}
