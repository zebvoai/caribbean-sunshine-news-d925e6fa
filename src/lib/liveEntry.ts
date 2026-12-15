import type { LiveBlogEntry } from "@/lib/mongoApi";

/** One item per line; leading bullets or numbers are dropped, empty lines ignored. */
export function parseLines(text: string, max = 8): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, "").trim())
    .filter(Boolean)
    .slice(0, max);
}

/** Reporter names separated by commas, "and" or "&". */
export function parseNames(text: string, max = 6): string[] {
  return text
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, max);
}

const stripTags = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/**
 * Headline and body for a live entry. Entries without their own headline use a leading
 * heading (or a first line that is entirely bold) from the body, so existing updates
 * written in the editor still get a headline.
 */
export function splitLiveEntry(entry: Pick<LiveBlogEntry, "title" | "content">): { title: string | null; body: string } {
  const content = entry.content || "";
  if (entry.title?.trim()) return { title: entry.title.trim(), body: content };
  const heading = content.match(/^\s*<(h[1-4])[^>]*>([\s\S]*?)<\/\1>/i);
  if (heading && stripTags(heading[2])) {
    return { title: stripTags(heading[2]), body: content.slice(heading[0].length) };
  }
  const bold = content.match(/^\s*<p[^>]*>\s*<(strong|b)>([\s\S]*?)<\/\1>\s*<\/p>/i);
  if (bold && stripTags(bold[2])) {
    return { title: stripTags(bold[2]), body: content.slice(bold[0].length) };
  }
  return { title: null, body: content };
}
