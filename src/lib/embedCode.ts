/** Embed code is stored base64-encoded inside the article body so HTML never breaks the editor. */
export function encodeEmbedCode(code: string): string {
  if (!code) return "";
  const bytes = new TextEncoder().encode(code);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

export function decodeEmbedCode(stored: string): string {
  if (!stored) return "";
  try {
    const bin = atob(stored);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    } catch {
      return bin; // older embeds were stored without UTF-8 encoding
    }
  } catch {
    return "";
  }
}

export function decodeHtmlAttr(value: string): string {
  return value.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
