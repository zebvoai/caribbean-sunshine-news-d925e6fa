import { describe, it, expect } from "vitest";
import { getLivePhotos } from "../../supabase/functions/_shared/livePhotos";

describe("live update photos", () => {
  it("keeps multiple photos in order with their own descriptions and captions", () => {
    const images = [
      { url: "https://example.com/one.jpg", alt: "First photo", caption: "First caption" },
      { url: "https://example.com/two.jpg", alt: "Second photo", caption: "Second caption" },
    ];
    expect(getLivePhotos({ images, image_url: images[0].url })).toEqual(images);
  });
  it("preserves older single-photo updates", () => {
    expect(getLivePhotos({ image_url: "https://example.com/old.jpg", image_alt: "Old photo", image_caption: "Original caption" })).toEqual([
      { url: "https://example.com/old.jpg", alt: "Old photo", caption: "Original caption" },
    ]);
  });
  it("does not restore a removed photo when a gallery is explicitly empty", () => {
    expect(getLivePhotos({ images: [], image_url: "https://example.com/old.jpg" })).toEqual([]);
  });
});