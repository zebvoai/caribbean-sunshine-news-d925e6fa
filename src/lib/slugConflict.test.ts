import { describe, expect, it, vi } from "vitest";
import { resolveSlugConflict, retiredSlug } from "../../supabase/functions/mongo-api/slugConflict";

const collection = (holder: any) => ({
  findOne: vi.fn(async () => holder),
  updateOne: vi.fn(async () => ({})),
});

describe("resolveSlugConflict", () => {
  it("lets a new article reuse the address of one in the Recycle Bin", async () => {
    const articles = collection({ _id: "6b2442986273556bbd87930e", title: "Old", status: "draft", deletedAt: new Date() });
    const result = await resolveSlugConflict(articles, "swearing-in");
    expect(result).toEqual({ ok: true });
    expect(articles.updateOne).toHaveBeenCalledWith(
      { _id: "6b2442986273556bbd87930e" },
      { $set: { slug: retiredSlug("swearing-in", "6b2442986273556bbd87930e") } },
    );
  });

  it("refuses an address a live article uses and names that article", async () => {
    const articles = collection({ _id: "a1", title: "Swearing-in ceremony", status: "draft", deletedAt: null });
    const result = await resolveSlugConflict(articles, "swearing-in");
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.message).toContain('"Swearing-in ceremony" (in Drafts)');
    expect(articles.updateOne).not.toHaveBeenCalled();
  });

  it("allows an article to keep its own address when it is edited", async () => {
    const articles = collection({ _id: "a1", title: "Mine", status: "published", deletedAt: null });
    expect(await resolveSlugConflict(articles, "mine", "a1")).toEqual({ ok: true });
    expect(articles.updateOne).not.toHaveBeenCalled();
  });
});
