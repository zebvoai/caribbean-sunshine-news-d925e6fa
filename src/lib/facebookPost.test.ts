import { describe, expect, it, vi } from "vitest";
import { buildArticlePost, confirmArticleShare, buildFacebookPost, htmlToText, publishEntryToFacebook, shareArticleToFacebook, shouldPostToFacebook, shouldShareArticle } from "../../supabase/functions/_shared/facebookPost";

const coverage = { slug: "election", status: "published" };
const entry = {
  id: "abc",
  title: "Polls close in Roseau",
  label: "breaking",
  content: "<p>Counting has started &amp; results are expected tonight.</p><figure><video src=\"x.mp4\"></video><figcaption>Clip</figcaption></figure><p>More soon.</p>",
  images: [{ url: "https://cdn.example.com/a.jpg", alt: "Queue", caption: null }],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const deps = (fetch: any) => ({ fetch, zernioKey: "test-private-key", sleep: async () => {}, pollAttempts: 2 });

describe("Facebook post for a live update", () => {
  it("contains the headline, text, link to the update and its photos", () => {
    const post = buildFacebookPost(coverage, entry);
    expect(post.content).toBe("BREAKING: Polls close in Roseau\n\nCounting has started & results are expected tonight.\n\nMore soon.\n\nFollow live updates: https://www.dominicanews.dm/live/election#update-abc");
    expect(post.mediaItems).toEqual([{ type: "image", url: "https://cdn.example.com/a.jpg", altText: "Queue" }]);
  });
  it("leaves embedded video blocks out of the text", () => {
    expect(htmlToText(entry.content)).not.toContain("Clip");
  });
  it("sends the full update beyond 700 characters without cutting off polling-station results", async () => {
    const paragraphs = Array.from({ length: 40 }, (_, i) => `Polling station ${i + 1}: Candidate A received 126 votes; Candidate B received 70 votes.`);
    paragraphs.push("Convent Prep: final polling-station results included.");
    const longEntry = { ...entry, content: paragraphs.map((p) => `<p>${p}</p>`).join("") };
    const expected = `BREAKING: Polls close in Roseau\n\n${paragraphs.join("\n\n")}\n\nFollow live updates: https://www.dominicanews.dm/live/election#update-abc`;
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/accounts")) return json({ data: [{ id: "page1", platformUserId: "owner:page:938215259383532" }] });
      if (url.endsWith("/posts") && init?.method === "POST") return json({ id: "p1" }, 202);
      if (url.includes("/jobs/job_post_p1")) return json({ status: "succeeded" });
      return json({ platforms: [{ platformPostUrl: "https://facebook.com/1" }] });
    });
    expect(buildFacebookPost(coverage, longEntry).content).toBe(expected);
    expect((await publishEntryToFacebook(coverage, longEntry, deps(fetch))).status).toBe("posted");
    const create = fetch.mock.calls.filter(([u, i]) => u.endsWith("/posts") && i?.method === "POST");
    expect(JSON.parse(create[0][1]!.body as string).content).toBe(expected);
  });
  it("keeps a first sentence that merely starts with the headline", () => {
    const post = buildFacebookPost(coverage, { id: "a", title: "Polls close in Roseau", content: "<p>Polls close in Roseau at 5pm as counting begins.</p>" });
    expect(post.content).toContain("Polls close in Roseau at 5pm as counting begins.");
    const repeated = buildFacebookPost(coverage, { id: "a", title: "Polls close", content: "<h2>Polls close</h2><p>Counting begins.</p>" });
    expect(repeated.content).toBe("Polls close\n\nCounting begins.\n\nFollow live updates: https://www.dominicanews.dm/live/election#update-a");
  });
  it("never throws on malformed text, so the update still saves", () => {
    expect(() => shouldPostToFacebook(coverage, { id: "a", content: "<p>x &#1114112; &#x110000;</p>" })).not.toThrow();
  });
  it("does not report a failure when only the status check fails after Zernio accepted the post", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/accounts")) return json({ data: [{ id: "page1", platformUserId: "owner:page:938215259383532" }] });
      if (url.endsWith("/posts") && init?.method === "POST") return json({ id: "p1" }, 202);
      return json({ error: { message: "not found" } }, 404);
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await publishEntryToFacebook(coverage, entry, deps(fetch));
    expect(result.status).toBe("unconfirmed");
    expect(fetch.mock.calls.filter(([u, i]) => u.endsWith("/posts") && i?.method === "POST")).toHaveLength(1);
  });
  it("is only sent for published coverage", () => {
    expect(shouldPostToFacebook(coverage, entry)).toBe(true);
    expect(shouldPostToFacebook({ slug: "election", status: "draft" }, entry)).toBe(false);
    expect(shouldPostToFacebook({ slug: "election", status: "scheduled" }, entry)).toBe(false);
  });
  it("uses the private key only with the direct Zernio API", async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => json({ data: [] }));
    await publishEntryToFacebook(coverage, entry, deps(fetch));
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/^https:\/\/api\.zernio\.com\/v2\/accounts/);
    expect(init!.headers).toMatchObject({ Authorization: "Bearer test-private-key" });
    expect(init!.headers).not.toHaveProperty("X-Connection-Api-Key");
  });
  it("does not call Zernio without the private project key", async () => {
    const fetch = vi.fn();
    expect((await publishEntryToFacebook(coverage, entry, { ...deps(fetch), zernioKey: undefined })).status).toBe("failed");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("never publishes to a different connected Facebook Page", async () => {
    const fetch = vi.fn(async () => json({ data: [{ id: "other", platformUserId: "owner:page:123" }] }));
    expect((await publishEntryToFacebook(coverage, entry, deps(fetch))).status).toBe("failed");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("selects Dominica News even when another Page is listed first", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/accounts")) return json({ data: [
        { id: "other", platformUserId: "owner:page:123" },
        { id: "news", platformUserId: "owner:page:938215259383532" },
      ] });
      if (url.endsWith("/posts") && init?.method === "POST") return json({ id: "p1" }, 202);
      if (url.includes("/jobs/")) return json({ status: "succeeded" });
      return json({ platforms: [{}] });
    });
    expect((await publishEntryToFacebook(coverage, entry, deps(fetch))).status).toBe("posted");
    const create = fetch.mock.calls.find(([u, i]) => u.endsWith("/posts") && i?.method === "POST")!;
    expect(JSON.parse(create[1]!.body as string).platforms[0].accountId).toBe("news");
  });
  it("publishes once to the connected page and reports the Facebook link", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/accounts")) return json({ data: [{ id: "page1", platformUserId: "owner:page:938215259383532" }] });
      if (url.endsWith("/posts") && init?.method === "POST") return json({ id: "p1" }, 202);
      if (url.includes("/jobs/job_post_p1")) return json({ status: "succeeded" });
      return json({ platforms: [{ platformPostUrl: "https://facebook.com/1" }] });
    });
    const result = await publishEntryToFacebook(coverage, entry, deps(fetch));
    expect(result).toEqual({ status: "posted", url: "https://facebook.com/1", error: null });
    const create = fetch.mock.calls.filter(([u, i]) => u.endsWith("/posts") && i?.method === "POST");
    expect(create).toHaveLength(1);
    expect((create[0][1] as any).headers["Idempotency-Key"]).toBe("live-entry-abc");
    expect(JSON.parse((create[0][1] as any).body)).toMatchObject({ publishNow: true, platforms: [{ platform: "facebook", accountId: "page1" }] });
  });
  it("retries without photos when Facebook rejects them", async () => {
    const bodies: any[] = [];
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/accounts")) return json({ data: [{ id: "page1", platformUserId: "owner:page:938215259383532" }] });
      if (url.endsWith("/posts") && init?.method === "POST") { bodies.push(JSON.parse(init.body as string)); return json({ id: `p${bodies.length}` }, 202); }
      if (url.includes("/jobs/job_post_p1")) return json({ status: "failed", errors: [{ message: "Image too large" }] });
      if (url.includes("/jobs/job_post_p2")) return json({ status: "succeeded" });
      return json({ platforms: [{}] });
    });
    const result = await publishEntryToFacebook(coverage, entry, deps(fetch));
    expect(result.status).toBe("posted");
    expect(bodies[0].mediaItems).toHaveLength(1);
    expect(bodies[1].mediaItems).toBeUndefined();
  });
  it("reports a failure instead of throwing when Zernio refuses", async () => {
    const fetch = vi.fn(async () => json({ error: { message: "Account needs reconnection" } }, 401));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await publishEntryToFacebook(coverage, entry, deps(fetch))).toEqual({ status: "failed", url: null, error: "Account needs reconnection" });
  });
});

describe("Facebook share for a published article", () => {
  const now = new Date("2026-12-17T19:00:00Z");
  const article = {
    _id: "a1", slug: "dlp-wins", title: "DLP wins 16 seats", excerpt: "Labour takes 16 of 21 seats.",
    status: "published", publishedAt: new Date("2026-12-17T11:00:00Z"),
  };
  const okFetch = () => vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes("/accounts")) return json({ data: [{ id: "page1", platformUserId: "owner:page:938215259383532" }] });
    if (url.endsWith("/posts") && init?.method === "POST") return json({ id: "p1" }, 202);
    if (url.includes("/jobs/job_post_p1")) return json({ status: "succeeded" });
    return json({ platforms: [{ platformPostUrl: "https://facebook.com/1" }] });
  });
  // Minimal stand-in for the articles collection, applying the claim filter like the database does.
  const collection = (doc: any) => ({
    doc,
    async findOne() { return this.doc ? { ...this.doc } : null; },
    async updateOne(filter: any, update: any) {
      const matches = Object.entries(filter).every(([k, v]) => {
        if (k === "_id") return true;
        if (k === "facebook") return this.doc.facebook == null;
        const actual = k.split(".").reduce((o: any, part) => o?.[part], this.doc) ?? null;
        return String(actual) === String(v);
      });
      if (!matches) return { modifiedCount: 0 };
      Object.assign(this.doc, update.$set);
      return { modifiedCount: 1 };
    },
  });

  it("links to the article with no attached photo, so Facebook shows the featured-image preview", () => {
    expect(buildArticlePost(article)).toEqual({
      content: "DLP wins 16 seats\n\nLabour takes 16 of 21 seats.\n\nRead more: https://www.dominicanews.dm/news/dlp-wins",
      mediaItems: [],
    });
    expect(buildArticlePost({ ...article, isBreaking: true }).content.startsWith("BREAKING: DLP wins 16 seats")).toBe(true);
  });
  it("shares only published, visible, recent articles that are not on Facebook yet", () => {
    expect(shouldShareArticle(article, now)).toBe(true);
    expect(shouldShareArticle({ ...article, status: "draft" }, now)).toBe(false);
    expect(shouldShareArticle({ ...article, status: "scheduled" }, now)).toBe(false);
    expect(shouldShareArticle({ ...article, deletedAt: now }, now)).toBe(false);
    expect(shouldShareArticle({ ...article, publishedAt: new Date("2026-12-10T11:00:00Z") }, now)).toBe(false);
    expect(shouldShareArticle({ ...article, facebook: { status: "posted" } }, now)).toBe(false);
    expect(shouldShareArticle({ ...article, facebook: { status: "unconfirmed" } }, now)).toBe(false);
    expect(shouldShareArticle({ ...article, facebook: { status: "sending", at: now } }, now)).toBe(false);
    expect(shouldShareArticle({ ...article, facebook: { status: "failed" } }, now)).toBe(true);
  });
  it("allows an explicit manual share after an opt-out or the automatic age window", async () => {
    const fetch = okFetch();
    const articles = collection({
      ...article,
      publishedAt: new Date("2026-12-10T11:00:00Z"),
      socialPlan: { facebook: false, twitter: false, scheduledFor: "2099-01-01T09:00" },
    });
    expect(shouldShareArticle(articles.doc, now)).toBe(false);
    expect(await shareArticleToFacebook(articles, "a1", deps(fetch), now)).toBeNull();
    const result = await shareArticleToFacebook(articles, "a1", deps(fetch), now, { manual: true });
    expect(result?.status).toBe("posted");
    const create = fetch.mock.calls.find(([u, i]) => u.endsWith("/posts") && i?.method === "POST")!;
    expect(JSON.parse(create[1]!.body as string)).toMatchObject({ publishNow: true });
    expect(JSON.parse(create[1]!.body as string)).not.toHaveProperty("scheduledFor");
    expect(articles.doc.socialPlan.facebook).toBe(false);
  });
  it("posts once and records the result; a second attempt posts nothing", async () => {
    const fetch = okFetch();
    const articles = collection({ ...article });
    const first = await shareArticleToFacebook(articles, "a1", deps(fetch), now);
    expect(first).toEqual({ status: "posted", url: "https://facebook.com/1", error: null });
    expect(articles.doc.facebook.status).toBe("posted");
    expect(await shareArticleToFacebook(articles, "a1", deps(fetch), now)).toBeNull();
    const creates = fetch.mock.calls.filter(([u, i]) => u.endsWith("/posts") && i?.method === "POST");
    expect(creates).toHaveLength(1);
    expect((creates[0][1]!.headers as any)["Idempotency-Key"]).toBe("article-a1");
    expect(JSON.parse(creates[0][1]!.body as string).mediaItems).toBeUndefined();
  });
  it("marks an unconfirmed share as posted once Facebook lists it, without posting again", async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => json({ data: [
      { content: "Other\n\nRead more: https://www.dominicanews.dm/news/dlp-wins-again", platforms: [{ status: "published", platformPostUrl: "https://facebook.com/other" }] },
      { content: "DLP wins\n\nRead more: https://www.dominicanews.dm/news/dlp-wins", platforms: [{ status: "published", platformPostUrl: "https://facebook.com/9" }] },
    ] }));
    const articles = collection({ ...article, facebook: { status: "unconfirmed", at: null } });
    expect(await confirmArticleShare(articles, "a1", deps(fetch))).toEqual({ status: "posted", url: "https://facebook.com/9", error: null });
    expect(articles.doc.facebook.url).toBe("https://facebook.com/9");
    expect(fetch.mock.calls.every(([, init]) => !init?.method)).toBe(true);
  });
  it("does not post when another run claimed the article first", async () => {
    const fetch = okFetch();
    const articles = collection({ ...article });
    const read = articles.findOne.bind(articles);
    // Another run marks the article between this run's read and its claim.
    articles.findOne = async () => { const seen = await read(); articles.doc.facebook = { status: "sending", at: now }; return seen; };
    expect(await shareArticleToFacebook(articles, "a1", deps(fetch), now)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
