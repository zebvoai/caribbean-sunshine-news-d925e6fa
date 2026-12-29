import { describe, expect, it, vi } from "vitest";
import { buildXArticlePost, buildXEntryPost, conciseXCaption, publishEntryToX, publishOnX, shareArticleToX, shouldShareOnX } from "../../supabase/functions/_shared/twitterPost";
const now = new Date("2026-12-26T08:00:00Z");
const article = { _id: "a1", title: "DLP wins", slug: "dlp-wins", status: "published", publishedAt: now };
const account = { id: "x1", platform: "twitter", platformUserId: "2029869568035037184", username: "Dominicanewsdm", needsReconnection: false };
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
function deps(mode = "published", accounts = [account]) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes("/accounts")) return json({ data: accounts });
    if (url.endsWith("/posts") && init?.method === "POST") return json({ id: "p1" }, 202);
    if (mode === "unreadable") return json({}, 503);
    return json({ platforms: [{ platform: "twitter", accountId: "x1", status: mode, platformPostUrl: "https://x.com/Dominicanewsdm/status/1" }] });
  });
  return { fetch, zernioKey: "mock-key", sleep: async () => {}, pollAttempts: 1 };
}
function collection(doc: any) {
  return {
    doc,
    async findOne() { return { ...this.doc }; },
    async updateOne(filter: any, update: any) {
      const match = Object.entries(filter).every(([k,v]) => {
        if (k === "_id") return true;
        const actual = k.split(".").reduce((o: any, key) => o?.[key], this.doc) ?? null;
        return String(actual) === String(v);
      });
      if (!match) return { modifiedCount: 0 };
      Object.assign(this.doc, update.$set);
      return { modifiedCount: 1 };
    },
  };
}
describe("X publish-once rules", () => {
  it("shares new published articles independently of Facebook status", () => {
    expect(shouldShareOnX({ ...article, facebook: { status: "posted" } }, now)).toBe(true);
    expect(shouldShareOnX({ ...article, facebook: { status: "failed" } }, now)).toBe(true);
  });
  it.each(["draft", "scheduled"])("does not share %s articles", (status) => {
    expect(shouldShareOnX({ ...article, status }, now)).toBe(false);
  });
  it("does not share deleted or old articles", () => {
    expect(shouldShareOnX({ ...article, deletedAt: now }, now)).toBe(false);
    expect(shouldShareOnX({ ...article, publishedAt: "2026-12-20T00:00:00Z" }, now)).toBe(false);
  });
  it.each(["posted", "unconfirmed", "sending"])("does not recreate a %s share", (status) => {
    expect(shouldShareOnX({ ...article, twitter: { status, at: now } }, now)).toBe(false);
  });
  it("allows an explicit manual X share after an opt-out or the automatic age window", async () => {
    const db = collection({
      ...article,
      publishedAt: "2026-12-20T00:00:00Z",
      socialPlan: { facebook: false, twitter: false, scheduledFor: "2099-01-01T09:00" },
    });
    const d = deps();
    expect(shouldShareOnX(db.doc, now)).toBe(false);
    expect(await shareArticleToX(db, "a1", d, now)).toBeNull();
    expect((await shareArticleToX(db, "a1", d, now, { manual: true }))?.status).toBe("posted");
    const create = d.fetch.mock.calls.find(([, i]) => i?.method === "POST")!;
    expect(JSON.parse(create[1]!.body as string)).toMatchObject({ publishNow: true });
    expect(JSON.parse(create[1]!.body as string)).not.toHaveProperty("scheduledFor");
    expect(db.doc.socialPlan.twitter).toBe(false);
  });
  it("atomically claims and records only one X share without changing Facebook", async () => {
    const facebook = { status: "posted" };
    const db = collection({ ...article, facebook });
    const d = deps();
    expect((await shareArticleToX(db, "a1", d, now))?.status).toBe("posted");
    expect(await shareArticleToX(db, "a1", d, now)).toBeNull();
    expect(db.doc.facebook).toBe(facebook);
    expect(db.doc.twitter.providerPostId).toBe("p1");
    const creates = d.fetch.mock.calls.filter(([,i]) => i?.method === "POST");
    expect(creates).toHaveLength(1);
    expect(creates[0][1]?.headers).toMatchObject({ "Idempotency-Key": "x-article-a1" });
    expect(JSON.parse(creates[0][1]?.body as string).platforms).toEqual([{ platform: "twitter", accountId: "x1" }]);
  });
  it("loses the claim safely if another worker claimed first", async () => {
    const db = collection({ ...article });
    db.findOne = async () => { db.doc.twitter = { status: "sending", at: now }; return { ...article }; };
    const d = deps();
    expect(await shareArticleToX(db, "a1", d, now)).toBeNull();
    expect(d.fetch).not.toHaveBeenCalled();
  });
});
describe("X account diagnostics", () => {
  it("returns a provider-free error and logs the account response summary when no account matches", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await publishOnX({ content: "Headline\n\nhttps://www.dominicanews.dm/news/story", mediaItems: [] }, "x-test", deps("published", []));
    expect(result.status).toBe("failed");
    expect(result.error).toContain("not connected");
    expect(result.error).not.toMatch(/zernio/i);
    expect(log).toHaveBeenCalledWith("X account lookup did not find one active account", expect.stringContaining('"received":0'));
    log.mockRestore();
  });
});

describe("X captions and destination", () => {
  it("uses headline and canonical article link without attached photos", () => {
    expect(buildXArticlePost(article)).toEqual({ content: "DLP wins\n\nhttps://www.dominicanews.dm/news/dlp-wins", mediaItems: [] });
  });
  it("keeps long Unicode headlines within a conservative 280 weighted budget and the URL intact", () => {
    const link = "https://www.dominicanews.dm/news/" + "a".repeat(500);
    const post = conciseXCaption("🌴".repeat(500), link);
    expect(post.endsWith(link)).toBe(true);
    expect(Array.from(post.slice(0, -link.length)).length * 2 + 23).toBeLessThanOrEqual(280);
    expect(post).toContain("…");
  });
  it("links to the individual live update and includes up to four photos", () => {
    const p = buildXEntryPost({ slug: "election" }, { id: "e1", label: "breaking", title: "Counting starts", images: Array.from({ length: 6 }, (_,i) => ({ url: `https://example.com/${i}.jpg` })) });
    expect(p.content).toBe("BREAKING: Counting starts\n\nhttps://www.dominicanews.dm/live/election#update-e1");
    expect(p.mediaItems).toHaveLength(4);
  });
  it.each(["draft", "scheduled"])("does not send entries on %s coverage", async (status) => {
    const d = deps();
    expect(await publishEntryToX({ status, slug: "election" }, { id: "e1", title: "News" }, d)).toBeNull();
    expect(d.fetch).not.toHaveBeenCalled();
  });
  it("requires the exact X account, not another connected account", async () => {
    const d = deps("published", [{ ...account, platformUserId: "another" }]);
    expect((await publishOnX(buildXArticlePost(article), "test", d)).status).toBe("failed");
    expect(d.fetch.mock.calls.some(([,i]) => i?.method === "POST")).toBe(false);
  });
  it("fails without a configured secret and never calls the provider", async () => {
    const d = deps();
    expect((await publishOnX(buildXArticlePost(article), "test", { ...d, zernioKey: undefined })).status).toBe("failed");
    expect(d.fetch).not.toHaveBeenCalled();
  });
  it("keeps accepted but unreadable or pending shares unconfirmed without another create", async () => {
    for (const mode of ["unreadable", "pending"]) {
      const d = deps(mode);
      expect((await publishOnX(buildXArticlePost(article), "test", d)).status).toBe("unconfirmed");
      expect(d.fetch.mock.calls.filter(([,i]) => i?.method === "POST")).toHaveLength(1);
    }
  });
});
