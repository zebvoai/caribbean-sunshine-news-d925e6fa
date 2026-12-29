import { z } from "npm:zod@3";
import { getLivePhotos } from "../_shared/livePhotos.ts";
import { MongoClient, ObjectId } from "npm:mongodb@6";
import { pingIndexNow } from "../_shared/indexnow.ts";
import { confirmArticleShare, publishEntryToFacebook, shareArticleToFacebook, shouldPostToFacebook } from "../_shared/facebookPost.ts";
import { publishEntryToX, shareArticleToX } from "../_shared/twitterPost.ts";
import { validateSocialPlan, defaultSocialPlan } from "../_shared/socialPlan.ts";
import { resolveSlugConflict } from "./slugConflict.ts";
import { verifyAiSession } from "../_shared/cmsAccess.ts";

const facebookDeps = () => ({
  fetch,
  zernioKey: Deno.env.get("ZERNIO_API_KEY"),
});
const hasCmsSession = (req: Request) => verifyAiSession(
  req.headers.get("x-cms-ai-token") || "",
  Deno.env.get("CMS_ADMIN_PASSWORD") || "",
  Deno.env.get("CMS_AI_SESSION_SECRET") || "",
);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cms-ai-token",
  // Without this, browsers block PATCH/PUT/DELETE when the admin calls the function directly (preview and lovable.app hosts).
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

const DB_NAME = "test";
let cachedClient: MongoClient | null = null;

async function getDb() {
  if (!cachedClient) {
    const uri = Deno.env.get("MONGODB_URI");
    if (!uri) throw new Error("MONGODB_URI is not configured");
    cachedClient = new MongoClient(uri);
    await cachedClient.connect();
  }
  return cachedClient.db(DB_NAME);
}

// ─── Normalizers ────────────────────────────────────────────────────────────

const sanitizeImageUrl = (url: string | null | undefined): string | null => {
  if (!url) return null;
  // Strip base64 data URIs — they bloat responses and break on constrained devices
  if (url.startsWith("data:")) return null;
  return url;
};

const decodeDataUriImage = (
  dataUri: string
): { bytes: Uint8Array; contentType: string; extension: string } | null => {
  const match = dataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;

  const [, contentType, base64] = match;
  const mimeToExtension: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/avif": "avif",
  };

  const extension = mimeToExtension[contentType.toLowerCase()] || "jpg";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return { bytes, contentType, extension };
};

function getStorageConfig() {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    throw new Error("Storage environment variables are not configured");
  }
  return { supabaseUrl, serviceKey };
}

async function uploadBytesToStorage(
  bytes: Uint8Array,
  contentType: string,
  extension: string
): Promise<string> {
  const { supabaseUrl, serviceKey } = getStorageConfig();
  const objectPath = `articles/${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const uploadRes = await fetch(
    `${supabaseUrl}/storage/v1/object/article-images/${objectPath}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": contentType,
        "x-upsert": "false",
      },
      body: bytes,
    }
  );

  if (!uploadRes.ok) {
    const details = await uploadRes.text();
    throw new Error(`Storage upload failed: ${uploadRes.status} ${details}`);
  }

  return `${supabaseUrl}/storage/v1/object/public/article-images/${objectPath}`;
}

async function uploadDataUriToStorage(dataUri: string): Promise<string> {
  const parsed = decodeDataUriImage(dataUri);
  if (!parsed) throw new Error("Invalid data URI image format");
  return uploadBytesToStorage(parsed.bytes, parsed.contentType, parsed.extension);
}

async function uploadExternalUrlToStorage(imageUrl: string): Promise<string> {
  const res = await fetch(imageUrl, {
    headers: { "User-Agent": "DominicaNews/1.0" },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);

  const ct = res.headers.get("content-type") || "image/jpeg";
  const extMap: Record<string, string> = {
    "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png",
    "image/webp": "webp", "image/gif": "gif", "image/avif": "avif",
  };
  const extension = extMap[ct.split(";")[0].trim().toLowerCase()] || "jpg";
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > 10 * 1024 * 1024) throw new Error("Image exceeds 10MB limit");

  return uploadBytesToStorage(bytes, ct, extension);
}

function isSupabaseStorageUrl(url: string): boolean {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  return url.startsWith(supabaseUrl);
}

const normalizeArticle = (doc: any, full = false) => {
  const base: any = {
    id: doc._id.toString(),
    title: doc.title || "",
    slug: doc.slug || "",
    excerpt: doc.excerpt || "",
    cover_image_url: sanitizeImageUrl(doc.featuredImage),
    cover_image_alt: doc.featuredImageAlt || null,
    is_breaking: doc.isBreaking || false,
    is_featured: doc.isFeatured || false,
    is_pinned: doc.isPinned || false,
    publication_status: doc.status || "draft",
    published_at: doc.publishedAt ? new Date(doc.publishedAt).toISOString() : null,
    scheduled_for: doc.scheduledFor ? new Date(doc.scheduledFor).toISOString() : null,
    view_count: doc.views || 0,
    meta_title: doc.seo?.metaTitle || doc.seo?.title || null,
    meta_description: doc.seo?.metaDescription || doc.seo?.description || null,
    seo_h1: doc.seo?.h1 || null,
    primary_category_id: doc.category?.toString() || null,
    author_id: doc.author?.toString() || null,
    tags: doc.tags || [],
    created_at: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updated_at: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
    social_plan: doc.socialPlan || defaultSocialPlan,
    twitter_post: doc.twitter?.status ? { status: doc.twitter.status, url: doc.twitter.url || null, error: doc.twitter.error || null, scheduledFor: doc.twitter.scheduledFor || null } : null,
    facebook_post: doc.facebook?.status ? { status: doc.facebook.status, url: doc.facebook.url || null, error: doc.facebook.error || null, scheduledFor: doc.facebook.scheduledFor || null } : null,
  };

  base.authors = doc._author
    ? {
        id: doc._author._id.toString(),
        full_name: doc._author.name || "Unknown",
        avatar_url: doc._author.avatarUrl || null,
        bio: doc._author.bio || null,
        role: doc._author.title || "reporter",
        slug: doc._author.slug || null,
      }
    : null;
  base.categories = doc._category
    ? { name: doc._category.name, slug: doc._category.slug }
    : null;

  if (full) {
    base.body = doc.content || doc.body || "";
    base.social_embeds = (doc.embeds || []).map((e: any) => ({
      platform: e.platform || "twitter",
      embed_url: e.url || e.embed_url || null,
      embed_code: e.code || e.embed_code || null,
    }));
    base.additional_category_ids = (doc.categories || []).map((c: any) => c.toString());
  }

  return base;
};

const normalizeCategory = (doc: any, articlesCount?: number) => ({
  id: doc._id.toString(),
  name: doc.name,
  slug: doc.slug,
  description: doc.description || "",
  display_order: doc.displayOrder || 0,
  is_pinned: doc.isPinned || false,
  articles_count: articlesCount ?? 0,
  created_at: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  updated_at: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
});

const normalizeAuthor = (doc: any) => ({
  id: doc._id.toString(),
  full_name: doc.name || "Unknown",
  role: doc.title || "Reporter",
  email: doc.email || null,
  bio: doc.bio || null,
  avatar_url: doc.avatarUrl || doc.avatar || null,
  is_active: doc.isActive !== false,
  articles_count: doc.articlesCount || 0,
  expertise: doc.expertise || [],
  specialization: doc.specialization || [],
  location: doc.location || null,
  slug: doc.slug || null,
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function jsonResponse(data: any, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, ...extraHeaders, "Content-Type": "application/json" },
  });
}

function jsonError(message: string, status = 500) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ─── Main handler ─────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const resource = url.searchParams.get("resource") || "";
    const db = await getDb();

    // ── ARTICLES/REPAIR-IMAGES (one-time migration helper) ──────────────────
    if (resource === "articles/repair-images" && req.method === "POST") {
      const payload = await req.json().catch(() => ({}));
      const requestedLimit = Number(payload?.limit ?? 50);
      const limit = Number.isFinite(requestedLimit)
        ? Math.min(Math.max(requestedLimit, 1), 200)
        : 50;
      const dryRun = Boolean(payload?.dry_run);

      const docs = await db
        .collection("articles")
        .find({ featuredImage: { $type: "string", $regex: "^data:image/" } })
        .limit(limit)
        .toArray();

      let repaired = 0;
      let failed = 0;
      const errors: Array<{ id: string; reason: string }> = [];

      for (const doc of docs) {
        try {
          const uploadedUrl = await uploadDataUriToStorage(doc.featuredImage);
          if (!dryRun) {
            await db.collection("articles").updateOne(
              { _id: doc._id },
              {
                $set: {
                  featuredImage: uploadedUrl,
                  updatedAt: new Date(),
                },
              }
            );
          }
          repaired += 1;
        } catch (e: any) {
          failed += 1;
          errors.push({
            id: doc._id.toString(),
            reason: e?.message || "unknown error",
          });
        }
      }

      return jsonResponse({
        scanned: docs.length,
        repaired,
        failed,
        dry_run: dryRun,
        errors: errors.slice(0, 20),
      });
    }

    // ── ARTICLES/MIGRATE-IMAGES (move external URLs to Supabase Storage) ────
    if (resource === "articles/migrate-images" && req.method === "POST") {
      const payload = await req.json().catch(() => ({}));
      const requestedLimit = Number(payload?.limit ?? 50);
      const limit = Number.isFinite(requestedLimit)
        ? Math.min(Math.max(requestedLimit, 1), 200)
        : 50;

      const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";

      // Find articles with non-null featuredImage that is NOT already in Supabase Storage
      const escapedUrl = supabaseUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const docs = await db
        .collection("articles")
        .find({
          featuredImage: { $type: "string" },
          $and: [
            { featuredImage: { $not: { $regex: `^${escapedUrl}` } } },
            { featuredImage: { $not: { $regex: "^data:" } } },
            { featuredImage: { $not: { $eq: "" } } },
          ],
        })
        .limit(limit)
        .toArray();

      let migrated = 0;
      let failed = 0;
      const errors: Array<{ id: string; title: string; reason: string }> = [];

      for (const doc of docs) {
        const url = doc.featuredImage;
        if (!url || typeof url !== "string" || url.length < 5) continue;
        if (isSupabaseStorageUrl(url) || url.startsWith("data:")) continue;

        try {
          const newUrl = await uploadExternalUrlToStorage(url);
          await db.collection("articles").updateOne(
            { _id: doc._id },
            { $set: { featuredImage: newUrl, updatedAt: new Date() } }
          );
          migrated += 1;
        } catch (e: any) {
          failed += 1;
          errors.push({
            id: doc._id.toString(),
            title: doc.title || "",
            reason: e?.message || "unknown error",
          });
        }
      }

      return jsonResponse({ scanned: docs.length, migrated, failed, errors: errors.slice(0, 20) });
    }



    // ── ARTICLES/VIEW (increment) ────────────────────────────────────────────
    if (resource === "articles/view" && req.method === "POST") {
      const { slug } = await req.json();
      await db.collection("articles").updateOne(
        { slug },
        { $inc: { views: 1 } }
      );
      return jsonResponse({ success: true });
    }

    // ── ARTICLES ─────────────────────────────────────────────────────────────
    // ── TRASH (soft-deleted articles) ──────────────────────────────────────────
    if (resource === "trash") {
      // Permanently delete
      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        await db.collection("articles").deleteOne({ _id: new ObjectId(id), deletedAt: { $ne: null } });
        return jsonResponse({ success: true });
      }

      // Restore (PATCH)
      if (req.method === "PATCH") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        await db.collection("articles").updateOne(
          { _id: new ObjectId(id) },
          { $unset: { deletedAt: "" }, $set: { updatedAt: new Date() } }
        );
        return jsonResponse({ success: true });
      }

      // GET list of trashed articles
      const docs = await db
        .collection("articles")
        .find({ deletedAt: { $ne: null } }, { projection: { content: 0, body: 0 } })
        .sort({ deletedAt: -1 })
        .limit(200)
        .toArray();

      return jsonResponse(docs.map((d: any) => ({
        ...normalizeArticle(d, false),
        deleted_at: d.deletedAt ? new Date(d.deletedAt).toISOString() : null,
      })));
    }

    // Explicitly shares a published article that is not on Facebook yet, or confirms an unconfirmed share; it can never post one twice.
    if (resource === "articles/share-facebook" && req.method === "POST") {
      const id = url.searchParams.get("id");
      if (!id || !ObjectId.isValid(id)) return jsonError("id required", 400);
      if (!hasCmsSession(req)) return jsonError("Your CMS session is missing or expired. Please try again.", 401);
      const result = await shareArticleToFacebook(db.collection("articles"), new ObjectId(id), { ...facebookDeps(), pollAttempts: 10 }, new Date(), { manual: true })
        ?? await confirmArticleShare(db.collection("articles"), new ObjectId(id), facebookDeps());
      if (!result) return jsonError("This article is already shared or being shared on Facebook, or is not published", 409);
      return jsonResponse({ facebook_post: { status: result.status, url: result.url, error: result.error } });
    }

    // Explicitly shares a published article that is not on X yet; the same atomic claim prevents duplicate posts.
    if (resource === "articles/share-x" && req.method === "POST") {
      const id = url.searchParams.get("id");
      if (!id || !ObjectId.isValid(id)) return jsonError("id required", 400);
      if (!hasCmsSession(req)) return jsonError("Your CMS session is missing or expired. Please try again.", 401);
      const result = await shareArticleToX(db.collection("articles"), new ObjectId(id), { ...facebookDeps(), pollAttempts: 10 }, new Date(), { manual: true });
      if (!result) return jsonError("This article is already shared or being shared on X, or is not published", 409);
      return jsonResponse({ twitter_post: { status: result.status, url: result.url, error: result.error } });
    }

    if (resource === "articles") {
      // Runs after the response so a slow or failing Facebook post never delays or blocks saving.
      const shareOnFacebook = (_id: ObjectId, manual: { facebook?: boolean; twitter?: boolean } = {}) => {
        const task = Promise.allSettled([
          shareArticleToFacebook(db.collection("articles"), _id, facebookDeps(), new Date(), { manual: manual.facebook === true }),
          shareArticleToX(db.collection("articles"), _id, facebookDeps(), new Date(), { manual: manual.twitter === true }),
        ]);
        (globalThis as any).EdgeRuntime?.waitUntil?.(task);
      };

      // DELETE (soft-delete: move to trash)
      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        await db.collection("articles").updateOne(
          { _id: new ObjectId(id) },
          { $set: { deletedAt: new Date(), updatedAt: new Date() } }
        );
        return jsonResponse({ success: true });
      }

      // UPDATE (PATCH)
      if (req.method === "PATCH") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        const body = await req.json();
        let socialPlan;
        if (body.social_plan !== undefined) {
          try { socialPlan = validateSocialPlan(body.social_plan); }
          catch (error) { return jsonError(error instanceof Error ? error.message : "Invalid social settings", 400); }
        }
        const now = new Date();
        const update: any = {
          updatedAt: now,
        };
        if (socialPlan) update.socialPlan = socialPlan;
        if (body.title !== undefined) update.title = body.title;
        if (body.slug !== undefined) update.slug = body.slug;
        if (body.body !== undefined) update.content = body.body;
        if (body.excerpt !== undefined) update.excerpt = body.excerpt;
        if (body.cover_image_url !== undefined) update.featuredImage = body.cover_image_url;
        if (body.cover_image_alt !== undefined) update.featuredImageAlt = body.cover_image_alt;
        if (body.publication_status !== undefined) update.status = body.publication_status;
        if (body.published_at !== undefined) update.publishedAt = body.published_at ? new Date(body.published_at) : null;
        if (body.scheduled_for !== undefined) update.scheduledFor = body.scheduled_for ? new Date(body.scheduled_for) : null;
        if (body.is_breaking !== undefined) update.isBreaking = body.is_breaking;
        if (body.is_featured !== undefined) update.isFeatured = body.is_featured;
        if (body.is_pinned !== undefined) update.isPinned = body.is_pinned;
        if (body.meta_title !== undefined || body.meta_description !== undefined || body.seo_h1 !== undefined) {
          update.seo = {
            metaTitle: body.meta_title ?? null,
            metaDescription: body.meta_description ?? null,
            h1: body.seo_h1 ?? null,
          };
        }
        if (body.social_embeds !== undefined) {
          update.embeds = (body.social_embeds || []).map((e: any) => ({
            platform: e.platform,
            url: e.embed_url || null,
            code: e.embed_code || null,
          }));
        }
        if (body.tags !== undefined) {
          update.tags = body.tags || [];
        }
        if (body.author_id !== undefined) {
          try { update.author = body.author_id ? new ObjectId(body.author_id) : null; } catch {}
        }
        if (body.primary_category_id !== undefined) {
          try { update.category = body.primary_category_id ? new ObjectId(body.primary_category_id) : null; } catch {}
        }
        if (body.additional_category_ids !== undefined) {
          update.categories = (body.additional_category_ids || []).map((cid: string) => {
            try { return new ObjectId(cid); } catch { return null; }
          }).filter(Boolean);
        }
        const slugCheck = await resolveSlugConflict(db.collection("articles"), update.slug, id);
        if (!slugCheck.ok) return jsonError(slugCheck.message, 409);
        const before = await db.collection("articles").findOne(
          { _id: new ObjectId(id) },
          { projection: { status: 1, socialPlan: 1, facebook: 1, twitter: 1 } }
        );
        await db.collection("articles").updateOne(
          { _id: new ObjectId(id) },
          { $set: update }
        );
        // A later edit may explicitly request a platform that was not selected at publication.
        const requestedSocial = before?.status === "published" && socialPlan ? {
          facebook: socialPlan.facebook && !before.facebook?.status && (before.socialPlan?.facebook === false || socialPlan.scheduledFor !== (before.socialPlan?.scheduledFor ?? null)),
          twitter: socialPlan.twitter && !before.twitter?.status && (before.socialPlan?.twitter === false || socialPlan.scheduledFor !== (before.socialPlan?.scheduledFor ?? null)),
        } : { facebook: false, twitter: false };
        const newlyRequestedSocial = requestedSocial.facebook || requestedSocial.twitter;
        if (before && before.status !== "published" && update.status === "published") shareOnFacebook(new ObjectId(id));
        else if (newlyRequestedSocial) shareOnFacebook(new ObjectId(id), requestedSocial);
        try {
          const saved = await db.collection("articles").findOne(
            { _id: new ObjectId(id) },
            { projection: { slug: 1, status: 1 } }
          );
          if (saved?.status === "published" && saved.slug) await pingIndexNow([saved.slug]);
        } catch (_) { /* non-blocking */ }
        return jsonResponse({ success: true });
      }

      // CREATE
      if (req.method === "POST") {
        const body = await req.json();
        let socialPlan;
        if (body.social_plan !== undefined) {
          try { socialPlan = validateSocialPlan(body.social_plan); }
          catch (error) { return jsonError(error instanceof Error ? error.message : "Invalid social settings", 400); }
        }
        const now = new Date();
        const doc: any = {
          socialPlan: socialPlan || defaultSocialPlan,
          title: body.title,
          slug: body.slug,
          content: body.body || "",
          excerpt: body.excerpt || "",
          featuredImage: body.cover_image_url || null,
          featuredImageAlt: body.cover_image_alt || null,
          status: body.publication_status || "draft",
          publishedAt: body.published_at ? new Date(body.published_at) : null,
          scheduledFor: body.scheduled_for ? new Date(body.scheduled_for) : null,
          isBreaking: body.is_breaking || false,
          isFeatured: body.is_featured || false,
          isPinned: body.is_pinned || false,
          seo: {
            metaTitle: body.meta_title || null,
            metaDescription: body.meta_description || null,
            h1: body.seo_h1 || null,
          },
          embeds: (body.social_embeds || []).map((e: any) => ({
            platform: e.platform,
            url: e.embed_url || null,
            code: e.embed_code || null,
          })),
          views: 0,
          likes: 0,
          shares: 0,
          tags: body.tags || [],
          gallery: [],
          comments: [],
          readingTime: 2,
          language: "en",
          createdAt: now,
          updatedAt: now,
        };

        if (body.author_id) {
          try { doc.author = new ObjectId(body.author_id); } catch {}
        }
        if (body.primary_category_id) {
          try { doc.category = new ObjectId(body.primary_category_id); } catch {}
        }
        if (body.additional_category_ids?.length) {
          doc.categories = body.additional_category_ids.map((id: string) => {
            try { return new ObjectId(id); } catch { return null; }
          }).filter(Boolean);
        }

        const slugCheck = await resolveSlugConflict(db.collection("articles"), doc.slug);
        if (!slugCheck.ok) return jsonError(slugCheck.message, 409);
        const result = await db.collection("articles").insertOne(doc);
        if (doc.status === "published") shareOnFacebook(result.insertedId);
        try {
          if (doc.status === "published" && doc.slug) await pingIndexNow([doc.slug]);
        } catch (e) { console.error("IndexNow ping failed", e); }
        return jsonResponse({ id: result.insertedId.toString() });
      }

      // GET single by slug
      const slug = url.searchParams.get("slug");
      if (slug) {
        const doc = await db.collection("articles").findOne({ slug, status: "published", $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] });
        if (!doc) return jsonError("Not found", 404);

        let _author = null;
        let _category = null;
        if (doc.author) {
          _author = await db.collection("authors").findOne({ _id: doc.author });
        }
        if (doc.category) {
          _category = await db.collection("categories").findOne({ _id: doc.category });
        }

        return jsonResponse(normalizeArticle({ ...doc, _author, _category }, true));
      }

      // GET single by id
      const id = url.searchParams.get("id");
      if (id) {
        try {
          const doc = await db.collection("articles").findOne({ _id: new ObjectId(id) });
          if (!doc) return jsonError("Not found", 404);
          return jsonResponse(normalizeArticle(doc, true));
        } catch {
          return jsonError("Invalid id", 400);
        }
      }

      // GET list
      const status = url.searchParams.get("status");
      const limit = parseInt(url.searchParams.get("limit") || "50");
      const skip = Math.max(0, parseInt(url.searchParams.get("skip") || "0"));
      const categoryId = url.searchParams.get("category_id");
      const categorySlug = url.searchParams.get("category_slug");
      const excludeId = url.searchParams.get("exclude_id");
      const isBreaking = url.searchParams.get("is_breaking");
      const searchQuery = url.searchParams.get("q");
      const authorIdParam = url.searchParams.get("author_id");
      const tagParam = url.searchParams.get("tag");

      const filter: any = { deletedAt: { $in: [null, undefined] } };
      if (status && status !== "all") filter.status = status;

      // Full-text search on title and excerpt
      if (searchQuery && searchQuery.trim().length > 0) {
        const escaped = searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (!filter.$and) filter.$and = [];
        filter.$and.push({
          $or: [
            { title: { $regex: escaped, $options: "i" } },
            { excerpt: { $regex: escaped, $options: "i" } },
          ],
        });
      }
      if (isBreaking === "true") filter.isBreaking = true;

      // Resolve category by slug if provided
      if (categorySlug) {
        const catDoc = await db.collection("categories").findOne({ slug: categorySlug });
        if (catDoc) {
          if (!filter.$and) filter.$and = [];
          filter.$and.push({
            $or: [
              { category: catDoc._id },
              { categories: catDoc._id },
            ],
          });
        } else {
          return jsonResponse([]);
        }
      } else if (categoryId) {
        let catObjId: ObjectId | null = null;
        try { catObjId = new ObjectId(categoryId); } catch {}
        if (catObjId) {
          if (!filter.$and) filter.$and = [];
          filter.$and.push({
            $or: [
              { category: catObjId },
              { categories: catObjId },
            ],
          });
        }
      }

      if (excludeId) {
        try { filter._id = { $ne: new ObjectId(excludeId) }; } catch {}
      }

      if (authorIdParam) {
        try { filter.author = new ObjectId(authorIdParam); } catch {}
      }

      if (tagParam) {
        filter.tags = tagParam;
      }

      const docs = await db
        .collection("articles")
        .find(filter, { projection: { content: 0, body: 0 } }) // exclude body for list perf
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray();

      // Batch-fetch authors and categories so list cards can show real names
      const authorIds = Array.from(
        new Set(docs.map((d: any) => d.author?.toString()).filter(Boolean))
      ).map((id) => new ObjectId(id as string));
      const categoryIds = Array.from(
        new Set(docs.map((d: any) => d.category?.toString()).filter(Boolean))
      ).map((id) => new ObjectId(id as string));

      const [authorDocs, categoryDocs] = await Promise.all([
        authorIds.length
          ? db.collection("authors").find({ _id: { $in: authorIds } }).toArray()
          : Promise.resolve([] as any[]),
        categoryIds.length
          ? db.collection("categories").find({ _id: { $in: categoryIds } }).toArray()
          : Promise.resolve([] as any[]),
      ]);

      const authorMap = new Map<string, any>(
        authorDocs.map((a: any) => [a._id.toString(), a])
      );
      const categoryMap = new Map<string, any>(
        categoryDocs.map((c: any) => [c._id.toString(), c])
      );

      const listCache = status === "published" && limit <= 12
        ? { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300" }
        : {};
      return jsonResponse(
        docs.map((d: any) =>
          normalizeArticle(
            {
              ...d,
              _author: d.author ? authorMap.get(d.author.toString()) || null : null,
              _category: d.category ? categoryMap.get(d.category.toString()) || null : null,
            },
            false
          )
        ),
        200,
        listCache
      );
    }

    // ── CATEGORIES ───────────────────────────────────────────────────────────
    if (resource === "categories") {
      // DELETE
      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        await db.collection("categories").deleteOne({ _id: new ObjectId(id) });
        return jsonResponse({ success: true });
      }

      // CREATE
      if (req.method === "POST") {
        const body = await req.json();
        const now = new Date();
        const doc: any = {
          name: body.name,
          slug: body.slug,
          description: body.description || "",
          displayOrder: body.display_order ?? 0,
          isPinned: body.is_pinned || false,
          createdAt: now,
          updatedAt: now,
          __v: 0,
        };
        const result = await db.collection("categories").insertOne(doc);
        return jsonResponse({ id: result.insertedId.toString() });
      }

      // UPDATE (PATCH)
      if (req.method === "PATCH") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        const body = await req.json();
        const update: any = { updatedAt: new Date() };
        if (body.name !== undefined) update.name = body.name;
        if (body.slug !== undefined) update.slug = body.slug;
        if (body.description !== undefined) update.description = body.description;
        if (body.display_order !== undefined) update.displayOrder = body.display_order;
        if (body.is_pinned !== undefined) update.isPinned = body.is_pinned;
        await db.collection("categories").updateOne(
          { _id: new ObjectId(id) },
          { $set: update }
        );
        return jsonResponse({ success: true });
      }

      // GET list with article counts
      const docs = await db
        .collection("categories")
        .find({})
        .sort({ displayOrder: 1, name: 1 })
        .toArray();

      // Count articles per category (primary + additional)
      const counts: Record<string, number> = {};
      for (const cat of docs) {
        const count = await db.collection("articles").countDocuments({
          $or: [{ category: cat._id }, { categories: cat._id }],
        });
        counts[cat._id.toString()] = count;
      }

      return jsonResponse(docs.map((d) => normalizeCategory(d, counts[d._id.toString()] || 0)));
    }

    // ── AUTHORS ──────────────────────────────────────────────────────────────
    if (resource === "authors") {
      // DELETE
      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        await db.collection("authors").deleteOne({ _id: new ObjectId(id) });
        return jsonResponse({ success: true });
      }

      // CREATE
      if (req.method === "POST") {
        const body = await req.json();
        const now = new Date();
        const doc: any = {
          name: body.full_name || body.name,
          title: body.role || "Reporter",
          avatarUrl: body.avatar_url || null,
          isActive: body.is_active !== false,
          expertise: body.expertise || [],
          specialization: body.specialization || [],
          slug: body.slug || null,
          articlesCount: 0,
          createdAt: now,
          updatedAt: now,
          __v: 0,
        };
        // Only include optional fields with unique indexes when they have actual values
        if (body.email) doc.email = body.email;
        if (body.bio) doc.bio = body.bio;
        if (body.location) doc.location = body.location;
        const result = await db.collection("authors").insertOne(doc);
        return jsonResponse({ id: result.insertedId.toString() });
      }

      // UPDATE (PATCH)
      if (req.method === "PATCH") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        const body = await req.json();
        const update: any = { updatedAt: new Date() };
        if (body.full_name !== undefined) update.name = body.full_name;
        if (body.email !== undefined) update.email = body.email;
        if (body.bio !== undefined) update.bio = body.bio;
        if (body.role !== undefined) update.title = body.role;
        if (body.avatar_url !== undefined) update.avatarUrl = body.avatar_url;
        if (body.is_active !== undefined) update.isActive = body.is_active;
        if (body.location !== undefined) update.location = body.location;
        await db.collection("authors").updateOne(
          { _id: new ObjectId(id) },
          { $set: update }
        );
        return jsonResponse({ success: true });
      }

      // GET list
      const docs = await db
        .collection("authors")
        .find({})
        .sort({ name: 1 })
        .toArray();
      return jsonResponse(docs.map(normalizeAuthor));
    }

    // ── PAGES ─────────────────────────────────────────────────────────────────
    if (resource === "pages") {
      // DELETE
      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        await db.collection("pages").deleteOne({ _id: new ObjectId(id) });
        return jsonResponse({ success: true });
      }

      // CREATE
      if (req.method === "POST") {
        const body = await req.json();
        const now = new Date();
        const doc: any = {
          title: body.title,
          subtitle: body.subtitle || null,
          slug: body.slug,
          body: body.body || "",
          is_active: body.is_active !== false,
          show_in_footer: body.show_in_footer !== false,
          display_order: body.display_order ?? 0,
          createdAt: now,
          updatedAt: now,
        };
        const result = await db.collection("pages").insertOne(doc);
        return jsonResponse({ id: result.insertedId.toString() });
      }

      // UPDATE (PATCH)
      if (req.method === "PATCH") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        const body = await req.json();
        const update: any = { updatedAt: new Date() };
        if (body.title !== undefined) update.title = body.title;
        if (body.subtitle !== undefined) update.subtitle = body.subtitle;
        if (body.slug !== undefined) update.slug = body.slug;
        if (body.body !== undefined) update.body = body.body;
        if (body.is_active !== undefined) update.is_active = body.is_active;
        if (body.show_in_footer !== undefined) update.show_in_footer = body.show_in_footer;
        if (body.display_order !== undefined) update.display_order = body.display_order;
        await db.collection("pages").updateOne(
          { _id: new ObjectId(id) },
          { $set: update }
        );
        return jsonResponse({ success: true });
      }

      // GET single by slug
      const slug = url.searchParams.get("slug");
      if (slug) {
        const doc = await db.collection("pages").findOne({ slug, is_active: { $ne: false } });
        if (!doc) return jsonError("Not found", 404);
        return jsonResponse({
          id: doc._id.toString(),
          title: doc.title,
          subtitle: doc.subtitle || null,
          slug: doc.slug,
          body: doc.body || "",
          is_active: doc.is_active !== false,
          show_in_footer: doc.show_in_footer !== false,
          display_order: doc.display_order || 0,
          created_at: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
          updated_at: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
        });
      }

      // GET single by id
      const id = url.searchParams.get("id");
      if (id) {
        try {
          const doc = await db.collection("pages").findOne({ _id: new ObjectId(id) });
          if (!doc) return jsonError("Not found", 404);
          return jsonResponse({
            id: doc._id.toString(),
            title: doc.title,
            subtitle: doc.subtitle || null,
            slug: doc.slug,
            body: doc.body || "",
            is_active: doc.is_active !== false,
            show_in_footer: doc.show_in_footer !== false,
            display_order: doc.display_order || 0,
            created_at: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
            updated_at: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
          });
        } catch {
          return jsonError("Invalid id", 400);
        }
      }

      // GET list
      const docs = await db
        .collection("pages")
        .find({})
        .sort({ display_order: 1, title: 1 })
        .toArray();
      return jsonResponse(docs.map((d: any) => ({
        id: d._id.toString(),
        title: d.title,
        subtitle: d.subtitle || null,
        slug: d.slug,
        body: d.body || "",
        is_active: d.is_active !== false,
        show_in_footer: d.show_in_footer !== false,
        display_order: d.display_order || 0,
        created_at: d.createdAt ? new Date(d.createdAt).toISOString() : null,
        updated_at: d.updatedAt ? new Date(d.updatedAt).toISOString() : null,
      })));
    }

    // ── TAGS ──────────────────────────────────────────────────────────────────
    if (resource === "tags") {
      // DELETE
      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        await db.collection("tags").deleteOne({ _id: new ObjectId(id) });
        return jsonResponse({ success: true });
      }

      // CREATE
      if (req.method === "POST") {
        const body = await req.json();
        const now = new Date();
        const slug = (body.slug || body.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        const existing = await db.collection("tags").findOne({ slug });
        if (existing) return jsonError("A tag with this slug already exists", 409);
        const doc: any = {
          name: body.name,
          slug,
          color: body.color || null,
          description: body.description || null,
          createdAt: now,
          updatedAt: now,
        };
        const result = await db.collection("tags").insertOne(doc);
        return jsonResponse({ id: result.insertedId.toString() });
      }

      // UPDATE (PATCH)
      if (req.method === "PATCH") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        const body = await req.json();
        const update: any = { updatedAt: new Date() };
        if (body.name !== undefined) update.name = body.name;
        if (body.slug !== undefined) update.slug = body.slug;
        if (body.color !== undefined) update.color = body.color;
        if (body.description !== undefined) update.description = body.description;
        await db.collection("tags").updateOne(
          { _id: new ObjectId(id) },
          { $set: update }
        );
        return jsonResponse({ success: true });
      }

      // GET list
      const docs = await db.collection("tags").find({}).sort({ name: 1 }).toArray();
      return jsonResponse(docs.map((d: any) => ({
        id: d._id.toString(),
        name: d.name,
        slug: d.slug,
        color: d.color || null,
        description: d.description || null,
        created_at: d.createdAt ? new Date(d.createdAt).toISOString() : null,
        updated_at: d.updatedAt ? new Date(d.updatedAt).toISOString() : null,
      })));
    }

    // ── LIVE UPDATES ─────────────────────────────────────────────────────────

    // Live-blog text helpers: trimmed strings, capped lists, known badge values only
    const cleanText = (v: unknown, max = 300): string | null => {
      const s = typeof v === "string" ? v.trim().slice(0, max) : "";
      return s || null;
    };
    const cleanList = (v: unknown, maxItems: number, maxLen: number): string[] =>
      Array.isArray(v)
        ? v.map((x) => cleanText(x, maxLen)).filter((x): x is string => !!x).slice(0, maxItems)
        : [];
    const cleanLabel = (v: unknown): string | null => (v === "breaking" || v === "developing" ? v : null);

    const photoSchema = z.array(z.object({
      url: z.string().url().refine((url) => /^https?:\/\//i.test(url), "Photo URL must use HTTP or HTTPS"),
      alt: z.string().trim().max(500).nullable().optional(),
      caption: z.string().trim().max(300).nullable().optional(),
    }));

    const entryAuthorIdsSchema = z.array(
      z.string().trim().regex(/^[a-f\d]{24}$/i, "Invalid author id")
    ).max(6);

    // Resolve selected profiles on the server so public bylines use real author names.
    const resolveEntryAuthors = async (value: unknown): Promise<
      { ids: string[]; name: string | null } | { error: string }
    > => {
      const parsed = entryAuthorIdsSchema.safeParse(value);
      if (!parsed.success) return { error: "Invalid authors: select authors from the author list" };
      const ids = [...new Set(parsed.data.map((id) => id.toLowerCase()))];
      const docs = ids.length
        ? await db.collection("authors").find({ _id: { $in: ids.map((id) => new ObjectId(id)) } }).toArray()
        : [];
      if (docs.length !== ids.length) return { error: "One or more selected authors no longer exist" };
      const namesById = new Map(docs.map((author: any) => [
        author._id.toString(),
        typeof author.name === "string" && author.name.trim() ? author.name.trim() : "Unknown",
      ]));
      const name = ids.map((id) => namesById.get(id)).filter(Boolean).join(" and ") || null;
      return { ids, name };
    };

    // Helper to normalize a live-blog entry
    const normEntry = (e: any) => ({
      id: e.id || e._id?.toString() || crypto.randomUUID(),
      content: e.content || "",
      images: getLivePhotos({ images: e.images, image_url: sanitizeImageUrl(e.image_url || e.imageUrl), image_alt: e.image_alt || e.imageAlt, image_caption: e.image_caption || e.imageCaption }),
      image_url: sanitizeImageUrl(e.image_url || e.imageUrl),
      image_alt: e.image_alt || e.imageAlt || null,
      author_ids: Array.isArray(e.authorIds) ? e.authorIds.map((id: any) => id?.toString()).filter(Boolean) : [],
      author_name: e.author_name || e.authorName || null,
      created_at: e.createdAt ? new Date(e.createdAt).toISOString() : new Date().toISOString(),
      is_pinned: e.isPinned || false,
      title: e.title || null,
      label: cleanLabel(e.label),
      image_caption: e.imageCaption || null,
      twitter_post: e.twitter?.status ? { status: e.twitter.status, url: e.twitter.url || null, error: e.twitter.error || null } : null,
      facebook_post: e.facebook?.status ? { status: e.facebook.status, url: e.facebook.url || null, error: e.facebook.error || null } : null,
    });

    const normLiveUpdate = (doc: any, includeEntries = false) => {
      const base: any = {
        id: doc._id.toString(),
        title: doc.title || "",
        slug: doc.slug || "",
        excerpt: doc.excerpt || "",
        summary: doc.summary || "",
        cover_image_url: sanitizeImageUrl(doc.featuredImage),
        cover_image_alt: doc.featuredImageAlt || null,
        is_live: doc.isLive !== false,
        publication_status: doc.status || "published",
        published_at: doc.publishedAt ? new Date(doc.publishedAt).toISOString() : null,
        meta_title: doc.seo?.metaTitle || null,
        meta_description: doc.seo?.metaDescription || null,
        tags: doc.tags || [],
        view_count: doc.views || 0,
        entries_count: (doc.entries || []).length,
        key_points: Array.isArray(doc.keyPoints) ? doc.keyPoints : [],
        authors: Array.isArray(doc.authors) ? doc.authors : [],
        cover_caption: doc.featuredImageCaption || null,
        author_id: doc.author?.toString() || null,
        primary_category_id: doc.category?.toString() || null,
        created_at: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
        updated_at: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
      };
      if (includeEntries) {
        base.entries = (doc.entries || []).map(normEntry).sort(
          (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      }
      return base;
    };

    if (resource === "liveupdates") {
      // DELETE
      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        await db.collection("liveupdates").deleteOne({ _id: new ObjectId(id) });
        return jsonResponse({ success: true });
      }

      // CREATE
      if (req.method === "POST") {
        const body = await req.json();
        const now = new Date();
        const doc: any = {
          title: body.title,
          slug: body.slug || body.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
          content: body.body || "",
          summary: body.summary || "",
          excerpt: body.excerpt || "",
          featuredImage: body.cover_image_url || null,
          featuredImageAlt: body.cover_image_alt || null,
          featuredImageCaption: cleanText(body.cover_caption, 300),
          keyPoints: cleanList(body.key_points, 8, 300),
          authors: cleanList(body.authors, 6, 80),
          isLive: body.is_live !== false,
          status: body.publication_status || "published",
          publishedAt: now,
          seo: {
            metaTitle: body.meta_title || null,
            metaDescription: body.meta_description || null,
          },
          tags: body.tags || [],
          entries: [],
          views: 0,
          createdAt: now,
          updatedAt: now,
        };
        if (body.author_id) {
          try { doc.author = new ObjectId(body.author_id); } catch {}
        }
        if (body.primary_category_id) {
          try { doc.category = new ObjectId(body.primary_category_id); } catch {}
        }
        const result = await db.collection("liveupdates").insertOne(doc);
        return jsonResponse({ id: result.insertedId.toString() });
      }

      // UPDATE (PATCH)
      if (req.method === "PATCH") {
        const id = url.searchParams.get("id");
        if (!id) return jsonError("id required", 400);
        const body = await req.json();
        const update: any = { updatedAt: new Date() };
        if (body.title !== undefined) update.title = body.title;
        if (body.slug !== undefined) update.slug = body.slug;
        if (body.body !== undefined) update.content = body.body;
        if (body.summary !== undefined) update.summary = body.summary;
        if (body.excerpt !== undefined) update.excerpt = body.excerpt;
        if (body.cover_image_url !== undefined) update.featuredImage = body.cover_image_url;
        if (body.cover_image_alt !== undefined) update.featuredImageAlt = body.cover_image_alt;
        if (body.cover_caption !== undefined) update.featuredImageCaption = cleanText(body.cover_caption, 300);
        if (body.key_points !== undefined) update.keyPoints = cleanList(body.key_points, 8, 300);
        if (body.authors !== undefined) update.authors = cleanList(body.authors, 6, 80);
        if (body.is_live !== undefined) update.isLive = body.is_live;
        if (body.publication_status !== undefined) update.status = body.publication_status;
        if (body.meta_title !== undefined || body.meta_description !== undefined) {
          update.seo = {
            metaTitle: body.meta_title || null,
            metaDescription: body.meta_description || null,
          };
        }
        if (body.tags !== undefined) update.tags = body.tags || [];
        if (body.author_id !== undefined) {
          try { update.author = body.author_id ? new ObjectId(body.author_id) : null; } catch {}
        }
        if (body.primary_category_id !== undefined) {
          try { update.category = body.primary_category_id ? new ObjectId(body.primary_category_id) : null; } catch {}
        }
        await db.collection("liveupdates").updateOne(
          { _id: new ObjectId(id) },
          { $set: update }
        );
        return jsonResponse({ success: true });
      }

      // GET single by id or slug
      const id = url.searchParams.get("id");
      const luSlug = url.searchParams.get("slug");
      if (id || luSlug) {
        try {
          const query = id ? { _id: new ObjectId(id) } : { slug: luSlug };
          const doc = await db.collection("liveupdates").findOne(query);
          if (!doc) return jsonError("Not found", 404);
          return jsonResponse(normLiveUpdate(doc, true));
        } catch {
          return jsonError("Invalid id", 400);
        }
      }

      // GET list
      const docs = await db.collection("liveupdates").find({}).sort({ updatedAt: -1, createdAt: -1 }).toArray();
      return jsonResponse(docs.map((d: any) => normLiveUpdate(d, false)));
    }

    // ── LIVE UPDATE ENTRIES (sub-resource) ────────────────────────────────────
    if (resource === "liveupdates/entries") {
      const parentId = url.searchParams.get("id");
      if (!parentId) return jsonError("id (live update id) required", 400);

      // POST — add a new entry
      if (req.method === "POST") {
        const body = await req.json();
        const photos = body.images === undefined ? null : photoSchema.safeParse(body.images);
        if (photos && !photos.success) return jsonError("Invalid photos: " + photos.error.message, 400);
        const selectedAuthors = body.author_ids === undefined ? null : await resolveEntryAuthors(body.author_ids);
        if (selectedAuthors && "error" in selectedAuthors) return jsonError(selectedAuthors.error, 400);
        const now = new Date();
        const entry = {
          id: crypto.randomUUID(),
          content: body.content || "",
          ...(photos?.success ? { images: photos.data.map((photo) => ({ ...photo, alt: photo.alt || null, caption: photo.caption || null })) } : {}),
          imageUrl: photos?.success ? photos.data[0]?.url || null : body.image_url || null,
          imageAlt: body.image_alt || null,
          authorIds: selectedAuthors ? selectedAuthors.ids.map((id) => new ObjectId(id)) : [],
          authorName: selectedAuthors ? selectedAuthors.name : cleanText(body.author_name, 80),
          title: cleanText(body.title, 200),
          label: cleanLabel(body.label),
          imageCaption: cleanText(body.image_caption, 300),
          isPinned: body.is_pinned || false,
          createdAt: now,
        };
        const coverage = await db.collection("liveupdates").findOne(
          { _id: new ObjectId(parentId) },
          { projection: { slug: 1, status: 1 } }
        );
        if (!coverage) return jsonError("Live update not found", 404);
        const toFacebook = shouldPostToFacebook(coverage, entry);
        const saved: any = toFacebook ? { ...entry, twitter: { status: "sending", url: null, error: null }, facebook: { status: "sending", url: null, error: null } } : entry;
        await db.collection("liveupdates").updateOne(
          { _id: new ObjectId(parentId) },
          { $push: { entries: saved }, $set: { updatedAt: now } }
        );
        if (toFacebook) {
          // Runs after the response so a slow or failing Facebook post never delays or blocks the update.
          const task = publishEntryToFacebook(coverage, entry, facebookDeps()).then((result) => db.collection("liveupdates").updateOne(
            { _id: new ObjectId(parentId), "entries.id": entry.id },
            { $set: { "entries.$.facebook": { ...result, at: new Date() } } }
          )).catch((e) => console.error("Facebook post bookkeeping failed:", e));
          (globalThis as any).EdgeRuntime?.waitUntil?.(task);
          const xTask = publishEntryToX(coverage, entry, facebookDeps()).then((result) => result && db.collection("liveupdates").updateOne(
            { _id: new ObjectId(parentId), "entries.id": entry.id },
            { $set: { "entries.$.twitter": { ...result, at: new Date() } } }
          )).catch((e) => console.error("X post bookkeeping failed:", e));
          (globalThis as any).EdgeRuntime?.waitUntil?.(xTask);
        }
        return jsonResponse({ success: true, entry: normEntry(saved) });
      }

      // DELETE — remove an entry by entry id
      if (req.method === "DELETE") {
        const entryId = url.searchParams.get("entry_id");
        if (!entryId) return jsonError("entry_id required", 400);
        await db.collection("liveupdates").updateOne(
          { _id: new ObjectId(parentId) },
          { $pull: { entries: { id: entryId } }, $set: { updatedAt: new Date() } }
        );
        return jsonResponse({ success: true });
      }

      // PATCH — update an entry
      if (req.method === "PATCH") {
        const entryId = url.searchParams.get("entry_id");
        if (!entryId) return jsonError("entry_id required", 400);
        const body = await req.json();
        const photos = body.images === undefined ? null : photoSchema.safeParse(body.images);
        if (photos && !photos.success) return jsonError("Invalid photos: " + photos.error.message, 400);
        const selectedAuthors = body.author_ids === undefined ? null : await resolveEntryAuthors(body.author_ids);
        if (selectedAuthors && "error" in selectedAuthors) return jsonError(selectedAuthors.error, 400);
        const setFields: any = { updatedAt: new Date() };
        if (photos?.success) {
          setFields["entries.$.images"] = photos.data.map((photo) => ({ ...photo, alt: photo.alt || null, caption: photo.caption || null }));
          setFields["entries.$.imageUrl"] = photos.data[0]?.url || null;
        }
        if (body.content !== undefined) setFields["entries.$.content"] = body.content;
        if (body.image_url !== undefined) setFields["entries.$.imageUrl"] = body.image_url;
        if (body.image_alt !== undefined) setFields["entries.$.imageAlt"] = body.image_alt;
        if (body.is_pinned !== undefined) setFields["entries.$.isPinned"] = body.is_pinned;
        if (body.title !== undefined) setFields["entries.$.title"] = cleanText(body.title, 200);
        if (body.label !== undefined) setFields["entries.$.label"] = cleanLabel(body.label);
        if (body.image_caption !== undefined) setFields["entries.$.imageCaption"] = cleanText(body.image_caption, 300);
        if (selectedAuthors) {
          setFields["entries.$.authorIds"] = selectedAuthors.ids.map((id) => new ObjectId(id));
          setFields["entries.$.authorName"] = selectedAuthors.name;
        } else if (body.author_name !== undefined) {
          setFields["entries.$.authorIds"] = [];
          setFields["entries.$.authorName"] = cleanText(body.author_name, 80);
        }
        await db.collection("liveupdates").updateOne(
          { _id: new ObjectId(parentId), "entries.id": entryId },
          { $set: setFields }
        );
        return jsonResponse({ success: true });
      }

      // GET — list entries (supports ?after= for polling)
      const after = url.searchParams.get("after");
      const doc = await db.collection("liveupdates").findOne(
        { _id: new ObjectId(parentId) },
        { projection: { entries: 1, isLive: 1, updatedAt: 1, summary: 1, title: 1 } }
      );
      if (!doc) return jsonError("Not found", 404);

      let entries = (doc.entries || []).map(normEntry);
      entries.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      if (after) {
        const afterDate = new Date(after).getTime();
        entries = entries.filter((e: any) => new Date(e.created_at).getTime() > afterDate);
      }

      return jsonResponse({
        entries,
        is_live: doc.isLive !== false,
        updated_at: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
        summary: doc.summary || "",
        title: doc.title || "",
      });
    }

    // ── SETTINGS ──────────────────────────────────────────────────────────────
    if (resource === "settings") {
      // GET — returns the single settings document (or defaults)
      if (req.method === "GET") {
        const doc = await db.collection("settings").findOne({ _type: "site" });
        const defaults = {
          site_name: "Dominica News",
          site_tagline: "Your Trusted Caribbean News Source",
          site_description: "Breaking news, politics, weather, sports and entertainment from Dominica and the Caribbean.",
          contact_email: "",
          contact_phone: "",
          contact_address: "",
          logo_url: "",
          favicon_url: "",
          primary_color: "#1a7a3a",
          secondary_color: "#2563ba",
          accent_color: "#dc2626",
          font_heading: "Playfair Display",
          font_body: "Source Sans 3",
          social_facebook: "https://www.facebook.com/dominicanews",
          social_twitter: "https://www.facebook.com/dominicanews",
          social_instagram: "https://www.instagram.com/dominicanews",
          social_youtube: "https://www.youtube.com/channel/UCvtEDb_00XXqe9oFUAkJ9ww",
          meta_title: "Dominica News - Breaking News & Caribbean Coverage",
          meta_description: "Your trusted source for breaking news, politics, weather updates, and Caribbean coverage.",
          articles_per_page: 20,
          show_breaking_ticker: true,
          show_featured_section: true,
          maintenance_mode: false,
          google_analytics_id: "",
        };
        if (!doc) {
          return jsonResponse(defaults);
        }
        return jsonResponse({ ...defaults, ...doc, id: doc._id.toString() });
      }

      // PUT — upsert the settings document
      if (req.method === "PUT" || req.method === "PATCH" || req.method === "POST") {
        const body = await req.json();
        const now = new Date();
        // Remove any _id or id from body
        delete body._id;
        delete body.id;
        delete body._type;
        
        await db.collection("settings").updateOne(
          { _type: "site" },
          { $set: { ...body, _type: "site", updatedAt: now } },
          { upsert: true }
        );
        return jsonResponse({ success: true });
      }

      return jsonError("Method not allowed", 405);
    }

    // ── OG-META (returns HTML with Open Graph tags for social previews) ──────
    if (resource === "og-meta") {
      const slug = url.searchParams.get("slug");
      if (!slug) return new Response("Missing slug", { status: 400, headers: corsHeaders });

      const SITE_NAME = "Dominica News";
      const SITE_URL = "https://www.dominicanews.dm";
      const DEFAULT_IMAGE = `${SITE_URL}/og-image.jpg`;
      const DEFAULT_DESC = "Your trusted source for breaking news, local updates, politics, business, culture, and community stories from Dominica and the Caribbean.";

      const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

      const buildHtml = (m: { title: string; desc: string; image: string; url: string; date?: string; author?: string }) =>
        `<!DOCTYPE html><html lang="en"><head>
<meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${m.title}</title>
<meta name="description" content="${m.desc}"/>
<meta property="og:type" content="article"/>
<meta property="og:site_name" content="${SITE_NAME}"/>
<meta property="og:title" content="${m.title}"/>
<meta property="og:description" content="${m.desc}"/>
<meta property="og:image" content="${esc(m.image)}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta property="og:image:type" content="image/jpeg"/>
<meta property="og:url" content="${esc(m.url)}"/>
${m.date ? `<meta property="article:published_time" content="${esc(m.date)}"/>` : ""}
${m.author ? `<meta property="article:author" content="${esc(m.author)}"/>` : ""}
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:site" content="@Dominicanewsdm"/>
<meta name="twitter:title" content="${m.title}"/>
<meta name="twitter:description" content="${m.desc}"/>
<meta name="twitter:image" content="${esc(m.image)}"/>
<meta http-equiv="refresh" content="0;url=${esc(m.url)}"/>
<link rel="canonical" href="${esc(m.url)}"/>
</head><body><p><a href="${esc(m.url)}">${m.title}</a></p></body></html>`;

      const pageUrl = `${SITE_URL}/news/${slug}`;
      const htmlHeaders = new Headers({
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, s-maxage=300, max-age=60",
        ...corsHeaders,
      });

      // Ensure image URL is permanently accessible (not an expiring CDN link)
      const resolveOgImage = (url: string): string => {
        if (!url || url.startsWith("data:")) return DEFAULT_IMAGE;
        // Facebook CDN URLs expire — fall back to default
        if (url.includes("fbcdn.net") || url.includes("facebook.com")) return DEFAULT_IMAGE;
        // Use direct Supabase storage URLs for OG images — crawlers can access them directly
        // (the /api/storage/ proxy doesn't reliably serve binary content to bots)
        return url;
      };

      const fallback = () => new Response(buildHtml({ title: SITE_NAME, desc: DEFAULT_DESC, image: DEFAULT_IMAGE, url: pageUrl }), { status: 200, headers: htmlHeaders });

      try {
        const doc = await db.collection("articles").findOne(
          { slug, status: "published", $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] },
          { projection: { title: 1, excerpt: 1, featuredImage: 1, seo: 1, publishedAt: 1, author: 1, cover_image_url: 1 } }
        );
        console.log("og-meta lookup:", slug, "found:", !!doc, doc ? { title: doc.title, featuredImage: doc.featuredImage?.substring(0, 80) } : null);
        if (!doc) return fallback();

        const title = esc(doc.seo?.metaTitle || doc.title || SITE_NAME);
        const desc = esc(doc.seo?.metaDescription || doc.excerpt || DEFAULT_DESC);
        const rawImg = doc.featuredImage || doc.cover_image_url || "";
        const ogImage = resolveOgImage(rawImg);

        let authorName = "";
        if (doc.author) {
          try {
            const a = await db.collection("authors").findOne({ _id: new ObjectId(String(doc.author)) });
            if (a) authorName = a.name || a.full_name || "";
          } catch { /* skip */ }
        }

        return new Response(buildHtml({
          title: `${title} | ${SITE_NAME}`,
          desc,
          image: ogImage,
          url: pageUrl,
          date: doc.publishedAt ? new Date(doc.publishedAt).toISOString() : undefined,
          author: authorName || undefined,
        }), { status: 200, headers: htmlHeaders });
      } catch (e) {
        console.error("og-meta error:", e);
        return fallback();
      }
    }

    return jsonError("Unknown resource", 400);
  } catch (err: any) {
    console.error("mongo-api error:", err);
    return jsonError(err.message || "Internal server error", 500);
  }
});
