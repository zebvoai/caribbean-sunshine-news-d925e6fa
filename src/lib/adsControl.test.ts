import { describe, expect, it } from "vitest";
import { isAdFreePath } from "./adsControl";

describe("isAdFreePath", () => {
  it("pauses ads on every admin panel page", () => {
    for (const p of ["/admin", "/admin/", "/admin/login", "/admin/articles/edit/123", "/admin/backup"]) {
      expect(isAdFreePath(p)).toBe(true);
    }
  });

  it("keeps ads on the rest of the website", () => {
    for (const p of ["/", "/news/some-story", "/category/politics", "/feed", "/administration-news", "/news/admin"]) {
      expect(isAdFreePath(p)).toBe(false);
    }
  });
});
