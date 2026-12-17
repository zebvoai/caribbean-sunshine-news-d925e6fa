// An article's web address (slug) is unique across the whole collection,
// including articles in the Recycle Bin. A trashed article must never block
// a new one, so its address is retired; a live article is a real conflict.

export interface SlugCollection {
  findOne(filter: any, options?: any): Promise<any>;
  updateOne(filter: any, update: any): Promise<any>;
}

export type SlugCheck = { ok: true } | { ok: false; message: string };

const STATUS_PLACE: Record<string, string> = {
  draft: "Drafts",
  scheduled: "Scheduled",
  published: "Published",
};

export function retiredSlug(slug: string, id: string): string {
  return `${slug}-removed-${id.slice(-6)}`;
}

/** Frees `slug` when only a trashed article holds it; otherwise names the live article using it. */
export async function resolveSlugConflict(
  articles: SlugCollection,
  slug: unknown,
  selfId?: string,
): Promise<SlugCheck> {
  if (typeof slug !== "string" || !slug) return { ok: true };
  const holder = await articles.findOne({ slug }, { projection: { title: 1, status: 1, deletedAt: 1 } });
  if (!holder) return { ok: true };
  const holderId = String(holder._id);
  if (selfId && holderId === selfId) return { ok: true };
  if (holder.deletedAt) {
    await articles.updateOne({ _id: holder._id }, { $set: { slug: retiredSlug(slug, holderId) } });
    return { ok: true };
  }
  const place = STATUS_PLACE[holder.status] || "Drafts";
  return {
    ok: false,
    message: `Another article already uses this web address: "${holder.title || "Untitled"}" (in ${place}). Open that article to edit it, or change the slug of this one.`,
  };
}
