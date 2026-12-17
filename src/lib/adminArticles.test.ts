import { afterEach, describe, expect, it, vi } from "vitest";
import { mongoApi, MongoArticle } from "./mongoApi";

const article = (id: string, status: MongoArticle["publication_status"]) =>
  ({ id, title: id, publication_status: status }) as MongoArticle;

describe("getAdminArticles", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns drafts and scheduled articles even when published ones fill the limit", async () => {
    const published = Array.from({ length: 100 }, (_, i) => article(`p${i}`, "published"));
    const spy = vi.spyOn(mongoApi, "getArticles").mockImplementation(async (params = {}) => {
      if (params.status === "published") return published.slice(0, params.limit);
      if (params.status === "draft") return [article("d1", "draft")];
      if (params.status === "scheduled") return [article("s1", "scheduled")];
      // A single unfiltered list is capped and holds published articles only.
      return published.slice(0, params.limit);
    });

    const result = await mongoApi.getAdminArticles(100);

    expect(result.filter((a) => a.publication_status === "draft").map((a) => a.id)).toEqual(["d1"]);
    expect(result.filter((a) => a.publication_status === "scheduled").map((a) => a.id)).toEqual(["s1"]);
    expect(result.filter((a) => a.publication_status === "published")).toHaveLength(100);
    expect(spy).toHaveBeenCalledTimes(3);
  });
});
