import { describe, it, expect, vi } from "vitest";
import { liveMetadata } from "../../supabase/functions/og-proxy/liveMetadata";
import handler from "../../api/og-meta";
import config from "../../vercel.json";
import { buildSeoTitle } from "./seoTitle";

describe("live coverage share previews", () => {
  it("identifies ongoing coverage as a live blog without an end time", () => {
    const m = liveMetadata({ slug: "election", title: "Election live", isLive: true,
      publishedAt: "2026-12-16T07:54:00-04:00", updatedAt: "2026-12-16T10:30:00-04:00" }, "https://www.dominicanews.dm");
    expect(m.structuredData["@type"]).toBe("LiveBlogPosting");
    expect(m.structuredData.coverageStartTime).toBe("2026-12-16T11:54:00.000Z");
    expect(m.structuredData).not.toHaveProperty("coverageEndTime");
    expect(m.structuredData.dateModified).toBe("2026-12-16T14:30:00.000Z");
  });
  it("marks ended coverage with its recorded end time", () => {
    const m = liveMetadata({ slug: "election", isLive: false, publishedAt: "2026-12-16T11:54:00Z",
      updatedAt: "2026-12-16T15:00:00Z" }, "https://www.dominicanews.dm");
    expect(m.structuredData.coverageEndTime).toBe("2026-12-16T15:00:00.000Z");
  });
  it("includes timestamped entries, reporters, photo galleries and anchored URLs newest first", () => {
    const m = liveMetadata({ slug: "election", authors: ["News desk"], entries: [
      { id: "first", content: "<h2>Polling opens</h2><p>Voters arrive.</p>", createdAt: "2026-12-16T12:00:00Z" },
      { id: "second", title: "Counting starts", content: "<p>Counting is underway.</p>", createdAt: "2026-12-16T14:00:00Z", authorName: "Reporter", images: [{ url: "https://example.com/photo.jpg" }] },
    ] }, "https://www.dominicanews.dm");
    const [latest, first] = m.structuredData.liveBlogUpdate;
    expect(latest).toMatchObject({ "@type": "BlogPosting", headline: "Counting starts", articleBody: "Counting is underway.",
      url: "https://www.dominicanews.dm/live/election#update-second", datePublished: "2026-12-16T14:00:00.000Z",
      author: { "@type": "Person", name: "Reporter" }, image: ["https://example.com/photo.jpg"] });
    expect(first.headline).toBe("Polling opens");
  });
  it("does not invent dates for missing or invalid stored timestamps", () => {
    const m = liveMetadata({ slug: "election", publishedAt: "invalid", entries: [{ content: "Update" }] }, "https://www.dominicanews.dm");
    expect(m.structuredData.coverageStartTime).toBeUndefined();
    expect(m.structuredData.liveBlogUpdate[0].datePublished).toBeUndefined();
  });
  it("preserves the full social headline independently of a shorter search title", () => {
    const headline = "Dominica Live Election Update: Polling starts for 20 constituencies";
    const m = liveMetadata({ slug: "election", title: headline, seo: { metaTitle: "Dominica election updates" } }, "https://www.dominicanews.dm");
    expect(m.socialTitle).toBe(headline);
    expect(m.title).toBe("Dominica election updates");
    expect(buildSeoTitle(headline).length).toBeLessThanOrEqual(60);
    expect(buildSeoTitle(headline)).not.toBe(m.socialTitle);
  });
  it("uses the coverage title, summary, own URL and sized cover, not homepage metadata", () => {
    const m = liveMetadata({ slug: "election", title: "Election live", excerpt: "Polling has started", featuredImage: "https://example.com/storage/v1/object/public/article-images/cover.jpg" }, "https://www.dominicanews.dm");
    expect(m.headline).toBe("Election live");
    expect(m.desc).toBe("Polling has started");
    expect(m.url).toBe("https://www.dominicanews.dm/live/election");
    expect(m.image).toBe("https://example.com/storage/v1/render/image/public/article-images/cover.jpg?width=1200&height=630&resize=cover&quality=75");
  });
  it("routes WhatsApp to the live preview before the app fallback", () => {
    const rules = config.rewrites;
    const live = rules.findIndex(r => r.source === "/live/:slug");
    expect(live).toBeGreaterThan(-1);
    expect(live).toBeLessThan(rules.findIndex(r => r.source === "/(.*)"));
    expect(rules[live].destination).toBe("/api/og-meta?page=live&slug=:slug");
    expect(rules[live].has?.[0].value).toContain("whatsapp");
  });
  it("forwards live preview requests and preserves a missing-coverage 404", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("Not found", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), send: vi.fn() };
    try {
      await handler({ query: { slug: "missing", page: "live" } } as any, res as any);
      expect(fetchMock.mock.calls[0][0]).toContain("?slug=missing&page=live");
      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
    } finally { vi.unstubAllGlobals(); }
  });
});