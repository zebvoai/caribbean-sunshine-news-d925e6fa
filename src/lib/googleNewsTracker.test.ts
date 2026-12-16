import { describe, expect, it } from "vitest";
import { buildPlacements, dateRange, resolveProperty } from "../../supabase/functions/google-news-tracker/tracker";

const live = { slug: "election", title: "Election live", publication_status: "published", published_at: "2026-12-16T11:54:00Z", is_live: true };
const page = "https://www.dominicanews.dm/live/election";

describe("Google News tracker", () => {
  it("marks coverage as appeared only on surfaces where Google reports it, from the earliest day", () => {
    const [row] = buildPlacements([live], {
      googleNews: [{ keys: [page, "2026-12-17"], impressions: 4 }, { keys: [page, "2026-12-16"], impressions: 1 }],
      newsTab: [{ keys: [page, "2026-12-16"], impressions: 0 }],
    });
    expect(row.surfaces.googleNews).toEqual({ seen: true, firstSeen: "2026-12-16", lastSeen: "2026-12-17" });
    expect(row.surfaces.newsTab).toEqual({ seen: false, firstSeen: null, lastSeen: null });
    expect(row.surfaces.search.seen).toBe(false);
  });

  it("does not credit coverage with another page's appearance, and never returns traffic figures", () => {
    const rows = buildPlacements([live], {
      googleNews: [
        { keys: ["https://www.dominicanews.dm/news/election", "2026-12-16"], impressions: 9 },
        { keys: ["https://www.dominicanews.dm/live/other", "2026-12-16"], impressions: 9 },
      ],
    });
    expect(rows[0].surfaces.googleNews.seen).toBe(false);
    expect(JSON.stringify(rows)).not.toMatch(/impressions|clicks/);
  });

  it("lists published coverage only", () => {
    const rows = buildPlacements([live, { ...live, slug: "draft", publication_status: "draft" }], {
      googleNews: [{ keys: ["https://www.dominicanews.dm/live/draft", "2026-12-16"], impressions: 3 }],
    });
    expect(rows.map((r) => r.slug)).toEqual(["election"]);
  });

  it("uses only a verified property that covers the site and never picks between several", () => {
    const target = "https://www.dominicanews.dm/";
    expect(resolveProperty([
      { siteUrl: "https://dominicanews.dm/", permissionLevel: "siteOwner" },
      { siteUrl: "https://www.dominicanews.dm/", permissionLevel: "siteUnverifiedUser" },
    ], target)).toEqual({ status: "none" });
    expect(resolveProperty([{ siteUrl: "https://www.dominicanews.dm/", permissionLevel: "siteOwner" }], target))
      .toEqual({ status: "selected", siteUrl: "https://www.dominicanews.dm/" });
    expect(resolveProperty([
      { siteUrl: "https://www.dominicanews.dm/", permissionLevel: "siteOwner" },
      { siteUrl: "sc-domain:dominicanews.dm", permissionLevel: "siteOwner" },
    ], target).status).toBe("multiple");
  });

  it("asks Google for the last 14 days by Google's Pacific-time calendar", () => {
    expect(dateRange(Date.parse("2026-12-17T03:00:00Z"))).toEqual({ startDate: "2026-12-03", endDate: "2026-12-16" });
  });
});
