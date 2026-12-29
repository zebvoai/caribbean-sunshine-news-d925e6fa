import { afterEach, describe, expect, it, vi } from "vitest";
import { buildImageCandidates, getOptimizedImageUrl, optimizeHtmlImages, responsiveImageSrcSet } from "./networkProxy";

const setHost = (hostname: string) => {
  vi.stubGlobal("window", { location: { hostname } });
};

afterEach(() => vi.unstubAllGlobals());

describe("WebP image delivery", () => {
  it("converts direct storage JPEGs through the image renderer", () => {
    setHost("localhost");
    expect(getOptimizedImageUrl("https://cdn.example.com/storage/v1/object/public/article-images/cover.jpg", { width: 800 })).toBe(
      "https://cdn.example.com/storage/v1/render/image/public/article-images/cover.jpg?width=800&format=webp&quality=75&resize=cover",
    );
  });

  it("converts same-origin proxied PNGs instead of returning the original", () => {
    setHost("www.dominicanews.dm");
    expect(getOptimizedImageUrl("/api/storage/article-images/cover.png", { width: 800 })).toBe(
      "/api/storage-render/article-images/cover.png?width=800&format=webp&quality=75&resize=cover",
    );
  });

  it("keeps the original image behind the optimized candidate", () => {
    setHost("www.dominicanews.dm");
    const candidates = buildImageCandidates("https://cdn.example.com/storage/v1/object/public/article-images/cover.jpg", { width: 800 });
    expect(candidates[0]).toContain("/api/storage-render/article-images/cover.jpg?");
    expect(candidates[1]).toBe("/api/storage/article-images/cover.jpg");
  });

  it("offers several responsive WebP widths in ascending order", () => {
    setHost("www.dominicanews.dm");
    const srcset = responsiveImageSrcSet("/api/storage/article-images/cover.jpg", [800, 320, 480, 320], { quality: 70, resize: "contain" });
    expect(srcset).toContain("width=320");
    expect(srcset).toContain("width=480");
    expect(srcset).toContain("width=800");
    expect(srcset.indexOf("width=320")).toBeLessThan(srcset.indexOf("width=480"));
    expect(srcset.indexOf("width=480")).toBeLessThan(srcset.indexOf("width=800"));
    expect(srcset).toContain("resize=contain");
    expect(srcset.match(/width=320/g)).toHaveLength(1);
  });

  it("leaves non-storage image URLs unchanged", () => {
    setHost("www.dominicanews.dm");
    expect(getOptimizedImageUrl("https://images.example.com/photo.jpg", { width: 800 })).toBe("https://images.example.com/photo.jpg");
  });

  it("converts article-body images and removes an overriding original srcset", () => {
    setHost("localhost");
    const html = '<p><img src="https://cdn.example.com/storage/v1/object/public/article-images/body.png" srcset="https://cdn.example.com/body.png 2x" alt="Story"></p>';
    const result = optimizeHtmlImages(html);
    expect(result).toContain("format=webp");
    expect(result).toContain("data-original-src=");
    expect(result).not.toContain("srcset=");
    expect(result).toContain('alt="Story"');
  });
});
