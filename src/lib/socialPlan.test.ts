import { describe, expect, it } from "vitest";
import { defaultSocialPlan, socialPostTiming, validateSocialPlan } from "../../supabase/functions/_shared/socialPlan";
import { shouldShareArticle, shareArticleToFacebook } from "../../supabase/functions/_shared/facebookPost";
import { shouldShareOnX, shareArticleToX } from "../../supabase/functions/_shared/twitterPost";

const now = new Date("2026-12-28T12:00:00Z");
const article = { _id: "a", title: "Roseau road repairs begin Monday", slug: "roseau-repairs", status: "published", publishedAt: now };
describe("article social choices", () => {
  it("defaults both platforms to checked", () => { expect(defaultSocialPlan).toEqual({ facebook: true, twitter: true, scheduledFor: null }); });
  it("honors independent opt-outs", () => {
    const socialPlan = { facebook: false, twitter: true, scheduledFor: null };
    expect(shouldShareArticle({ ...article, socialPlan }, now)).toBe(false);
    expect(shouldShareOnX({ ...article, socialPlan }, now)).toBe(true);
    expect(shouldShareOnX({ ...article, socialPlan: { ...socialPlan, twitter: false } }, now)).toBe(false);
  });
  it("interprets picked time in Dominica rather than the browser timezone", () => {
    const plan = { ...defaultSocialPlan, scheduledFor: "2026-12-28T09:00" };
    expect(socialPostTiming(plan, now)).toEqual({ scheduledFor: "2026-12-28T09:00", timezone: "America/Dominica" });
    expect(new Date(`${plan.scheduledFor}-04:00`).toISOString()).toBe("2026-12-28T13:00:00.000Z");
  });
  it("never submits a scheduled social post before website publication", () => {
    const socialPlan = { ...defaultSocialPlan, scheduledFor: "2027-01-01T10:00" };
    for (const status of ["draft", "scheduled"]) {
      expect(shouldShareArticle({ ...article, status, socialPlan }, now)).toBe(false);
      expect(shouldShareOnX({ ...article, status, socialPlan }, now)).toBe(false);
    }
  });
  it("does not recreate posts already scheduled with the provider", () => {
    expect(shouldShareArticle({ ...article, facebook: { status: "scheduled" } }, now)).toBe(false);
    expect(shouldShareOnX({ ...article, twitter: { status: "scheduled" } }, now)).toBe(false);
  });
  it("rejects invalid settings", () => {
    expect(() => validateSocialPlan({ facebook: "yes", twitter: true, scheduledFor: null })).toThrow();
    expect(() => validateSocialPlan({ ...defaultSocialPlan, scheduledFor: "not a date" })).toThrow();
  });
  it.each(["facebook", "twitter"])("submits a future %s post to Zernio without publishNow or status polling", async (platform) => {
    const socialPlan = { ...defaultSocialPlan, scheduledFor: "2099-01-01T09:00" };
    let saved: Record<string, unknown> = { ...article, socialPlan };
    const collection = { findOne: async () => saved, updateOne: async (_filter: unknown, update: { $set: Record<string, unknown> }) => { saved = { ...saved, ...update.$set }; return { modifiedCount: 1 }; } };
    const requests: { url: string; body?: Record<string, unknown> }[] = [];
    const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input); requests.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify(url.includes("/accounts") ? { data: [{ id: "fb", platformUserId: "profile:page:938215259383532", needsReconnection: false }, { id: "x", platform: "twitter", platformUserId: "2029869568035037184", username: "Dominicanewsdm", needsReconnection: false }] } : { id: "post-1", status: "scheduled" }));
    };
    const result = await (platform === "facebook" ? shareArticleToFacebook : shareArticleToX)(collection, "a", { fetch: fetcher, zernioKey: "test-key" }, now);
    expect(result?.status).toBe("scheduled");
    const body = requests.find(r => r.body)?.body;
    expect(body).toMatchObject({ scheduledFor: "2099-01-01T09:00", timezone: "America/Dominica" });
    expect(body).not.toHaveProperty("publishNow");
    expect(requests).toHaveLength(2);
  });
});