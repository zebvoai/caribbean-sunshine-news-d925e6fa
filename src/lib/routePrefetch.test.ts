import { describe, expect, it, vi } from "vitest";
import { prefetchRoute } from "./routePrefetch";
import { prefetchArticle } from "@/lib/articleCache";

vi.mock("@/lib/articleCache", () => ({ prefetchArticle: vi.fn() }));

describe("route prefetching", () => {
  it("does not download full article data for visibility-only prefetching", () => {
    vi.mocked(prefetchArticle).mockClear();
    prefetchRoute("/news/a-story", false);
    expect(prefetchArticle).not.toHaveBeenCalled();
    prefetchRoute("/news/a-story");
    expect(prefetchArticle).toHaveBeenCalledWith("a-story");
  });
});
