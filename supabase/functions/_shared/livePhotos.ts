export interface LivePhoto {
  url: string;
  alt: string | null;
  caption: string | null;
}

/** Prefer the gallery; fall back to the original single-photo fields for older entries. */
export function getLivePhotos(entry: { images?: LivePhoto[]; image_url?: string | null; image_alt?: string | null; image_caption?: string | null }): LivePhoto[] {
  if (Array.isArray(entry.images)) return entry.images.filter((photo) => !!photo.url);
  return entry.image_url ? [{ url: entry.image_url, alt: entry.image_alt || null, caption: entry.image_caption || null }] : [];
}
