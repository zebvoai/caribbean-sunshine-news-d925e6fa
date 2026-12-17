import { describe, expect, it, vi } from "vitest";
import { buildFacebookPost, htmlToText, publishEntryToFacebook, shouldPostToFacebook } from "../../supabase/functions/mongo-api/facebookPost";

const coverage = { slug: "election", status: "published" };
const entry = {
  id: "abc",
  title: "Polls close in Roseau",
  label: "breaking",
  content: "<p>Counting has started &amp; results are expected tonight.</p><figure><video src=\"x.mp4\"></video><figcaption>Clip</figcaption></figure><p>More soon.</p>",
  images: [{ url: "https://cdn.example.com/a.jpg", alt: "Queue", caption: null }],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const deps = (fetch: any) => ({ fetch, lovableKey: "l", zernioKey: "z", sleep: async () => {}, pollAttempts: 2 });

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
      if (url.includes("/accounts")) return json({ data: [{ id: "page1" }] });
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
      if (url.includes("/accounts")) return json({ data: [{ id: "page1" }] });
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
  it("publishes once to the connected page and reports the Facebook link", async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/accounts")) return json({ data: [{ id: "page1" }] });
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
      if (url.includes("/accounts")) return json({ data: [{ id: "page1" }] });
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
