import { describe, expect, it } from "vitest";
import { isPreviewHost } from "./previewHost";

describe("isPreviewHost", () => {
  it("allows the editor preview and local development", () => {
    for (const h of [
      "localhost",
      "id-preview--422f9474-602f-4b58-93ae-91e6a3ccc054.lovable.app",
      "id-preview-6--422f9474-602f-4b58-93ae-91e6a3ccc054.lovable.app",
      "preview--caribbean-sunshine-news.lovable.app",
    ]) {
      expect(isPreviewHost(h)).toBe(true);
    }
  });

  it("never treats the public site as a preview", () => {
    for (const h of [
      "www.dominicanews.dm",
      "dominicanews.dm",
      "caribbean-sunshine-news.lovable.app",
      "project--422f9474-602f-4b58-93ae-91e6a3ccc054.lovable.app",
      "id-preview--x.example.com",
    ]) {
      expect(isPreviewHost(h)).toBe(false);
    }
  });
});
