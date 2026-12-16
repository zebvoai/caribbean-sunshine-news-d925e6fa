// Pure rules for the admin Google News tracker. No network calls here so the rules can be tested.
export const SITE_URL = "https://www.dominicanews.dm";

// Search Console result types we report on, in display order.
export const SURFACES = [
  { key: "googleNews", type: "googleNews" },
  { key: "newsTab", type: "news" },
  { key: "search", type: "web" },
] as const;
export type SurfaceKey = (typeof SURFACES)[number]["key"];

export interface SiteEntry { siteUrl: string; permissionLevel?: string }
export interface AnalyticsRow { keys?: string[]; impressions?: number }
export interface Coverage { slug?: string; title?: string; is_live?: boolean; publication_status?: string; published_at?: string | null }
export interface Placement { seen: boolean; firstSeen: string | null; lastSeen: string | null }
export interface CoveragePlacement {
  slug: string; title: string; url: string; is_live: boolean; published_at: string | null;
  surfaces: Record<SurfaceKey, Placement>;
}
export type PropertyResolution =
  | { status: "selected"; siteUrl: string }
  | { status: "none" }
  | { status: "multiple"; candidates: string[] };

function coversTarget(siteUrl: string, target: URL): boolean {
  if (siteUrl.startsWith("sc-domain:")) {
    const domain = siteUrl.slice("sc-domain:".length).toLowerCase();
    const host = target.hostname.toLowerCase();
    return host === domain || host.endsWith(`.${domain}`);
  }
  try {
    return target.href.startsWith(new URL(siteUrl).href);
  } catch {
    return false;
  }
}

/** Only a verified property Google returned may be used; several matches are never chosen between silently. */
export function resolveProperty(entries: SiteEntry[], targetUrl: string): PropertyResolution {
  const target = new URL(targetUrl);
  const matches = (entries || []).filter(
    (e) => e && typeof e.siteUrl === "string" && e.permissionLevel !== "siteUnverifiedUser" && coversTarget(e.siteUrl, target),
  );
  if (matches.length === 0) return { status: "none" };
  if (matches.length === 1) return { status: "selected", siteUrl: matches[0].siteUrl };
  return { status: "multiple", candidates: matches.map((e) => e.siteUrl) };
}

/** Search Console reports by Pacific-time day, so the range is worked out in that zone. */
export function dateRange(now: number, days = 14): { startDate: string; endDate: string } {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });
  return { startDate: fmt.format(new Date(now - (days - 1) * 86400000)), endDate: fmt.format(new Date(now)) };
}

export function liveSlugFromPage(pageUrl: string): string | null {
  try {
    const match = new URL(pageUrl).pathname.match(/^\/live\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

/** Published coverage only, newest first. */
export function publishedCoverage(list: Coverage[], limit = 25): Coverage[] {
  return (Array.isArray(list) ? list : [])
    .filter((c) => c && c.publication_status === "published" && c.slug && c.title)
    .sort((a, b) => (Date.parse(b.published_at || "") || 0) - (Date.parse(a.published_at || "") || 0))
    .slice(0, limit);
}

/**
 * A coverage page counts as appearing on a surface only on days Google reports at least one
 * impression for it there. The result carries dates only, never click or impression figures.
 */
export function buildPlacements(coverage: Coverage[], rowsBySurface: Partial<Record<SurfaceKey, AnalyticsRow[]>>): CoveragePlacement[] {
  const seenDates: Record<string, Record<string, string[]>> = {};
  for (const { key } of SURFACES) {
    for (const row of rowsBySurface[key] || []) {
      const [page, date] = row.keys || [];
      if (!page || !/^\d{4}-\d{2}-\d{2}$/.test(date || "") || !(Number(row.impressions) > 0)) continue;
      const slug = liveSlugFromPage(page);
      if (!slug) continue;
      ((seenDates[slug] ||= {})[key] ||= []).push(date);
    }
  }
  return publishedCoverage(coverage).map((c) => {
    const surfaces = {} as Record<SurfaceKey, Placement>;
    for (const { key } of SURFACES) {
      const dates = (seenDates[c.slug!]?.[key] || []).slice().sort();
      surfaces[key] = { seen: dates.length > 0, firstSeen: dates[0] || null, lastSeen: dates[dates.length - 1] || null };
    }
    return {
      slug: c.slug!, title: c.title!, url: `${SITE_URL}/live/${encodeURIComponent(c.slug!)}`,
      is_live: c.is_live !== false, published_at: c.published_at || null, surfaces,
    };
  });
}
