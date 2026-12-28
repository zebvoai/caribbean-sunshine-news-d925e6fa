import { describe, expect, it } from "vitest";
import { mergeHomeNews, newsTimestamp } from "./homeNewsOrder";

describe("ended coverage homepage ordering", () => {
  const article = { slug: "new-story", newsTimestamp: 30 };
  const olderArticle = { slug: "older-story", newsTimestamp: 10 };
  const coverage = { slug: "ended-live", newsTimestamp: 20 };

  it("places ended coverage among regular articles by original publication time", () => {
    expect(mergeHomeNews([article, olderArticle], [coverage], false, 10).map(x => x.slug))
      .toEqual(["new-story", "ended-live", "older-story"]);
  });
  it("does not put old coverage ahead of unloaded newer article pages", () => {
    expect(mergeHomeNews([article], [coverage], true, 30)).toEqual([article]);
    expect(mergeHomeNews([article, olderArticle], [coverage], true, 10).map(x => x.slug))
      .toEqual(["new-story", "ended-live", "older-story"]);
  });
  it("uses publication time rather than later coverage edits or end time", () => {
    expect(newsTimestamp({ published_at: "2026-12-16T12:00:00Z", created_at: "2026-12-15T12:00:00Z" }))
      .toBe(Date.parse("2026-12-16T12:00:00Z"));
    expect(newsTimestamp({ published_at: null, created_at: "2026-12-15T12:00:00Z" }))
      .toBe(Date.parse("2026-12-15T12:00:00Z"));
  });
});