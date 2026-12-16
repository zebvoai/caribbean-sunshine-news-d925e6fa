import { describe, expect, it, vi } from "vitest";
import { buildNewsXml, fetchAllArticles, newsEntries, newsSitemapResponse } from "../../supabase/functions/news-sitemap/newsSitemap";

const now = Date.parse("2026-12-16T14:44:00Z");
const published_at = "2026-12-16T11:54:00Z";
const live = { slug: "election", title: "Election & counting <live>", publication_status: "published", published_at };
const request = (query = "") => new Request(`https://www.dominicanews.dm/news-sitemap.xml${query}`);

describe("Google News sitemap", () => {
  it("includes published live coverage and articles with their original publication dates", () => {
    const entries = newsEntries([{ slug: "story", title: "News", published_at }], [live], now);
    expect(entries.map(e => e.url)).toContain("https://www.dominicanews.dm/live/election");
    expect(entries.map(e => e.url)).toContain("https://www.dominicanews.dm/news/story");
    const xml = buildNewsXml(entries);
    expect(xml).toContain("<news:publication_date>2026-12-16T11:54:00.000Z</news:publication_date>");
    expect(xml).toContain("Election &amp; counting &lt;live&gt;");
    expect(xml).not.toContain("<lastmod>");
  });
  it("excludes drafts, scheduled, deleted and unpublished coverage", () => {
    expect(newsEntries([
      { slug: "draft", title: "Draft", status: "draft", published_at },
      { slug: "scheduled", title: "Scheduled", status: "scheduled", published_at },
      { slug: "deleted", title: "Deleted", published_at, deleted_at: published_at },
    ], [{ ...live, publication_status: "draft" }, { ...live, publication_status: undefined }], now)).toEqual([]);
  });
  it("keeps ended published coverage eligible, without requiring active status", () => {
    expect(newsEntries([], [{ ...live, is_live: false } as typeof live], now)).toHaveLength(1);
  });
  it("uses the 48-hour window, excludes invalid/future dates, and never refreshes old publication dates", () => {
    const boundary = new Date(now - 48 * 60 * 60 * 1000).toISOString();
    const rows = [
      { ...live, slug: "boundary", published_at: boundary },
      { ...live, slug: "old", published_at: new Date(Date.parse(boundary) - 1).toISOString(), updated_at: published_at },
      { ...live, slug: "invalid", published_at: "invalid" },
      { ...live, slug: "future", published_at: new Date(now + 1).toISOString() },
      { ...live, slug: "missing", published_at: undefined },
    ];
    expect(newsEntries([], rows, now).map(e => e.url)).toEqual(["https://www.dominicanews.dm/live/boundary"]);
  });
  it("uses stored creation date only when the publication date is missing", () => {
    const entries = newsEntries([], [{ ...live, published_at: undefined, created_at: published_at }], now);
    expect(entries[0].timestamp).toBe(Date.parse(published_at));
  });
  it("reads every article page, advancing by the actual response length", async () => {
    const read = vi.fn().mockResolvedValueOnce([{ slug: "one" }, { slug: "two" }]).mockResolvedValueOnce([{ slug: "three" }]).mockResolvedValueOnce([]);
    expect(await fetchAllArticles(read)).toHaveLength(3);
    expect(read.mock.calls.map(call => call[1].skip)).toEqual(["0", "2", "3"]);
  });
  it("returns retryable errors rather than a successful empty sitemap when either read fails", async () => {
    for (const failed of ["articles", "liveupdates"]) {
      const read = vi.fn(async (resource: string) => { if (resource === failed) throw new Error("Unavailable"); return []; });
      const response = await newsSitemapResponse(request(), read, {}, now);
      expect(response.status).toBe(503);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.headers.get("Retry-After")).toBe("300");
    }
  });
  it("splits over 1,000 news entries into linked pages instead of silently omitting them", async () => {
    const rows = Array.from({ length: 1001 }, (_, i) => ({ ...live, slug: `live-${i}` }));
    const read = vi.fn(async (resource: string) => resource === "articles" ? [] : rows);
    const root = await newsSitemapResponse(request(), read, {}, now);
    expect(await root.text()).toContain("<loc>https://www.dominicanews.dm/news-sitemap.xml?page=2</loc>");
    const first = await newsSitemapResponse(request("?page=1"), read, {}, now);
    const second = await newsSitemapResponse(request("?page=2"), read, {}, now);
    expect((await first.text()).match(/<news:news>/g)).toHaveLength(1000);
    expect((await second.text()).match(/<news:news>/g)).toHaveLength(1);
    expect((await newsSitemapResponse(request("?page=3"), read, {}, now)).status).toBe(404);
  });
  it("rejects invalid page input before reading data", async () => {
    const read = vi.fn();
    expect((await newsSitemapResponse(request("?page=-1"), read, {}, now)).status).toBe(400);
    expect(read).not.toHaveBeenCalled();
  });
});