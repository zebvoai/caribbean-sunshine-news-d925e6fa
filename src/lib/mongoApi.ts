import type { SocialPlan } from "../../supabase/functions/_shared/socialPlan";
import type { LivePhoto } from "../../supabase/functions/_shared/livePhotos";
/**
 * Frontend helper for calling the mongo-api edge function.
 * All database operations go through this module.
 */

const DIRECT_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mongo-api`;
const PROXY_BASE = "/api/mongo-api";
const ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const isPreviewHost =
  typeof window !== "undefined" &&
  (window.location.hostname.includes("lovable.app") ||
    window.location.hostname.includes("lovableproject.com") ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1");

const BASES = isPreviewHost ? [DIRECT_BASE] : [PROXY_BASE, DIRECT_BASE];

const headers = {
  apikey: ANON_KEY,
  Authorization: `Bearer ${ANON_KEY}`,
};

async function fetchJsonSafely<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers || {}),
    },
  });

  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();

  if (!contentType.includes("application/json")) {
    const preview = text.substring(0, 180).replace(/\s+/g, " ").trim();
    throw new Error(
      `Unexpected response format (${contentType || "unknown"}). Status ${response.status}. ${preview || "Empty response."}`
    );
  }

  const data = text ? JSON.parse(text) : {};

  if (!response.ok) {
    const error = new Error(data.error || `Request failed: ${response.status}`) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }

  return data as T;
}

async function requestWithFallback<T>(params: Record<string, string>, init?: RequestInit): Promise<T> {
  const qs = new URLSearchParams(params).toString();
  let lastError: Error | null = null;

  for (const base of BASES) {
    try {
      return await fetchJsonSafely<T>(`${base}?${qs}`, init);
    } catch (err) {
      lastError = err as Error;
    }
  }

  throw lastError || new Error("Request failed");
}

async function get<T>(params: Record<string, string>, init?: RequestInit): Promise<T> {
  return requestWithFallback<T>(params, init);
}

async function post<T>(params: Record<string, string>, body: unknown, extraHeaders?: Record<string, string>): Promise<T> {
  return requestWithFallback<T>(params, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(extraHeaders || {}) },
    body: JSON.stringify(body),
  });
}

async function del<T>(params: Record<string, string>): Promise<T> {
  return requestWithFallback<T>(params, { method: "DELETE" });
}

// ─── Article types ────────────────────────────────────────────────────────────

export interface FacebookPostStatus { status: "sending" | "scheduled" | "posted" | "unconfirmed" | "failed"; url: string | null; error: string | null; scheduledFor?: string | null }

export interface MongoArticle {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  is_breaking: boolean;
  is_featured: boolean;
  is_pinned: boolean;
  publication_status: string;
  published_at: string | null;
  scheduled_for: string | null;
  view_count: number;
  meta_title: string | null;
  meta_description: string | null;
  seo_h1: string | null;
  primary_category_id: string | null;
  author_id: string | null;
  created_at: string | null;
  updated_at: string | null;
  social_plan?: SocialPlan;
  facebook_post?: FacebookPostStatus | null;
  twitter_post?: FacebookPostStatus | null;
  // Full article only:
  body?: string;
  tags?: string[];
  additional_category_ids?: string[];
  social_embeds?: { platform: string; embed_url: string | null; embed_code: string | null }[];
  authors?: { id: string; full_name: string; avatar_url: string | null; bio: string | null; role: string; slug?: string | null } | null;
  categories?: { name: string; slug: string } | null;
}

export interface MongoCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  is_pinned: boolean;
  articles_count: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface MongoAuthor {
  id: string;
  full_name: string;
  role: string;
  email: string | null;
  bio: string | null;
  avatar_url: string | null;
  is_active: boolean;
  articles_count: number;
  expertise: string[];
  specialization: string[];
  location: string | null;
  slug: string | null;
}

export interface MongoPage {
  id: string;
  title: string;
  subtitle: string | null;
  slug: string;
  body: string;
  is_active: boolean;
  show_in_footer: boolean;
  display_order: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface SiteSettings {
  id?: string;
  site_name: string;
  site_tagline: string;
  site_description: string;
  contact_email: string;
  contact_phone: string;
  contact_address: string;
  logo_url: string;
  favicon_url: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  font_heading: string;
  font_body: string;
  social_facebook: string;
  social_twitter: string;
  social_instagram: string;
  social_youtube: string;
  meta_title: string;
  meta_description: string;
  articles_per_page: number;
  show_breaking_ticker: boolean;
  show_featured_section: boolean;
  maintenance_mode: boolean;
  google_analytics_id: string;
}

export interface MongoTag {
  id: string;
  name: string;
  slug: string;
  color: string | null;
  description: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface MongoLiveUpdate {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  summary: string;
  body?: string;
  cover_image_url: string | null;
  cover_image_alt?: string | null;
  is_live: boolean;
  publication_status: string;
  published_at: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  tags?: string[];
  view_count: number;
  entries_count: number;
  entries?: LiveBlogEntry[];
  /** Optional short bullet points shown under the headline. */
  key_points?: string[];
  /** Optional byline names. */
  authors?: string[];
  /** Optional caption shown under the cover image. */
  cover_caption?: string | null;
  author_id?: string | null;
  primary_category_id?: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface LiveBlogEntry {
  images?: LivePhoto[];
  id: string;
  content: string;
  image_url: string | null;
  image_alt: string | null;
  /** Selected newsroom author profiles; legacy entries may only have author_name. */
  author_ids?: string[];
  author_name: string | null;
  created_at: string;
  is_pinned: boolean;
  /** Optional headline shown above the entry text. */
  title?: string | null;
  /** Optional status badge on the entry. */
  label?: "breaking" | "developing" | null;
  /** Optional caption shown under the entry image. */
  image_caption?: string | null;
  /** Outcome of the automatic Facebook Page post for this entry; null when none was sent. */
  facebook_post?: FacebookPostStatus | null;
  twitter_post?: FacebookPostStatus | null;
}

export interface CreateLiveUpdatePayload {
  title: string;
  slug?: string;
  excerpt?: string;
  body?: string;
  summary?: string;
  cover_image_url?: string | null;
  cover_image_alt?: string | null;
  cover_caption?: string | null;
  key_points?: string[];
  authors?: string[];
  is_live?: boolean;
  publication_status?: string;
  meta_title?: string | null;
  meta_description?: string | null;
  tags?: string[];
  author_id?: string | null;
  primary_category_id?: string | null;
}

export interface CreateArticlePayload {
  social_plan?: SocialPlan;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  cover_image_url?: string | null;
  cover_image_alt?: string | null;
  author_id?: string | null;
  primary_category_id?: string | null;
  additional_category_ids?: string[];
  tags?: string[];
  publication_status: "draft" | "published" | "scheduled";
  published_at?: string | null;
  scheduled_for?: string | null;
  is_breaking?: boolean;
  is_featured?: boolean;
  is_pinned?: boolean;
  meta_title?: string | null;
  meta_description?: string | null;
  seo_h1?: string | null;
  social_embeds?: { platform: string; embed_url?: string | null; embed_code?: string | null }[];
}

// ─── API methods ─────────────────────────────────────────────────────────────

export const mongoApi = {
  /**
   * Articles for admin screens. Drafts and scheduled articles have no
   * publication date, so they sort after every published article and fall
   * off a single capped list; fetch each status on its own instead.
   */
  async getAdminArticles(publishedLimit = 100): Promise<MongoArticle[]> {
    const [published, scheduled, drafts] = await Promise.all([
      mongoApi.getArticles({ status: "published", limit: publishedLimit }),
      mongoApi.getArticles({ status: "scheduled", limit: 1000 }),
      mongoApi.getArticles({ status: "draft", limit: 1000 }),
    ]);
    return [...published, ...scheduled, ...drafts];
  },

  /** List articles with optional filters */
  getArticles(params: {
    status?: string;
    limit?: number;
    skip?: number;
    category_id?: string;
    category_slug?: string;
    exclude_id?: string;
    is_breaking?: boolean;
    q?: string;
    author_id?: string;
    tag?: string;
  } = {}): Promise<MongoArticle[]> {
    const p: Record<string, string> = { resource: "articles" };
    if (params.status) p.status = params.status;
    if (params.limit) p.limit = String(params.limit);
    if (params.skip) p.skip = String(params.skip);
    if (params.category_id) p.category_id = params.category_id;
    if (params.category_slug) p.category_slug = params.category_slug;
    if (params.exclude_id) p.exclude_id = params.exclude_id;
    if (params.is_breaking) p.is_breaking = "true";
    if (params.q) p.q = params.q;
    if (params.author_id) p.author_id = params.author_id;
    if (params.tag) p.tag = params.tag;
    // Small public article lists are the homepage's critical request.
    const init = params.status === "published" && (params.limit ?? 50) <= 12
      ? ({ priority: "high" } as RequestInit)
      : undefined;
    return get<MongoArticle[]>(p, init);
  },

  /** Get a single published article by slug (includes body, author, category) */
  getArticleBySlug(slug: string): Promise<MongoArticle> {
    return get<MongoArticle>({ resource: "articles", slug });
  },

  /** Get a single article by id (admin use, includes body) */
  getArticleById(id: string): Promise<MongoArticle> {
    return get<MongoArticle>({ resource: "articles", id });
  },

  /** Create a new article */
  createArticle(payload: CreateArticlePayload): Promise<{ id: string }> {
    return post<{ id: string }>({ resource: "articles" }, payload);
  },

  /** Update an existing article by id */
  updateArticle(id: string, payload: Partial<CreateArticlePayload>): Promise<{ success: boolean }> {
    return requestWithFallback<{ success: boolean }>(
      { resource: "articles", id },
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
  },

  /** Delete an article by id */
  deleteArticle(id: string): Promise<{ success: boolean }> {
    return del<{ success: boolean }>({ resource: "articles", id });
  },

  /** Explicitly share a published article that is not on Facebook yet */
  shareArticleOnFacebook(id: string, cmsToken?: string): Promise<{ facebook_post: FacebookPostStatus }> {
    return post<{ facebook_post: FacebookPostStatus }>({ resource: "articles/share-facebook", id }, {}, cmsToken ? { "x-cms-ai-token": cmsToken } : undefined);
  },

  /** Explicitly share a published article that is not on X yet */
  shareArticleOnX(id: string, cmsToken?: string): Promise<{ twitter_post: FacebookPostStatus }> {
    return post<{ twitter_post: FacebookPostStatus }>({ resource: "articles/share-x", id }, {}, cmsToken ? { "x-cms-ai-token": cmsToken } : undefined);
  },

  /** Increment view count for an article */
  incrementView(slug: string): Promise<{ success: boolean }> {
    return post<{ success: boolean }>({ resource: "articles/view" }, { slug });
  },

  /** List all categories */
  getCategories(): Promise<MongoCategory[]> {
    return get<MongoCategory[]>({ resource: "categories" });
  },

  /** Create a new category */
  createCategory(payload: { name: string; slug: string; description?: string; display_order?: number; is_pinned?: boolean }): Promise<{ id: string }> {
    return post<{ id: string }>({ resource: "categories" }, payload);
  },

  /** Update a category */
  updateCategory(id: string, payload: Partial<{ name: string; slug: string; description: string; display_order: number; is_pinned: boolean }>): Promise<{ success: boolean }> {
    return requestWithFallback<{ success: boolean }>(
      { resource: "categories", id },
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
  },

  /** Delete a category */
  deleteCategory(id: string): Promise<{ success: boolean }> {
    return del<{ success: boolean }>({ resource: "categories", id });
  },

  /** List all authors */
  getAuthors(): Promise<MongoAuthor[]> {
    return get<MongoAuthor[]>({ resource: "authors" });
  },

  /** Create a new author */
  createAuthor(payload: { full_name: string; email?: string; bio?: string; role?: string; avatar_url?: string; is_active?: boolean; location?: string; slug?: string }): Promise<{ id: string }> {
    return post<{ id: string }>({ resource: "authors" }, payload);
  },

  /** Update an author */
  updateAuthor(id: string, payload: Partial<{ full_name: string; email: string; bio: string; role: string; avatar_url: string; is_active: boolean; location: string }>): Promise<{ success: boolean }> {
    return requestWithFallback<{ success: boolean }>(
      { resource: "authors", id },
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
  },

  /** Delete an author */
  deleteAuthor(id: string): Promise<{ success: boolean }> {
    return del<{ success: boolean }>({ resource: "authors", id });
  },

  /** Repair legacy base64 article images by migrating them to storage URLs */
  repairLegacyImages(limit = 30): Promise<{
    scanned: number;
    repaired: number;
    failed: number;
    dry_run: boolean;
    errors: Array<{ id: string; reason: string }>;
  }> {
    return post<{
      scanned: number;
      repaired: number;
      failed: number;
      dry_run: boolean;
      errors: Array<{ id: string; reason: string }>;
    }>({ resource: "articles/repair-images" }, { limit });
  },

  /** Migrate external image URLs to Supabase Storage */
  migrateExternalImages(limit = 50): Promise<{
    scanned: number;
    migrated: number;
    failed: number;
    errors: Array<{ id: string; title: string; reason: string }>;
  }> {
    return post<{
      scanned: number;
      migrated: number;
      failed: number;
      errors: Array<{ id: string; title: string; reason: string }>;
    }>({ resource: "articles/migrate-images" }, { limit });
  },

  // ─── Pages ──────────────────────────────────────────────────────────────────

  /** List all pages */
  getPages(): Promise<MongoPage[]> {
    return get<MongoPage[]>({ resource: "pages" });
  },

  /** Get a single page by slug */
  getPageBySlug(slug: string): Promise<MongoPage> {
    return get<MongoPage>({ resource: "pages", slug });
  },

  /** Get a single page by id */
  getPageById(id: string): Promise<MongoPage> {
    return get<MongoPage>({ resource: "pages", id });
  },

  /** Create a new page */
  createPage(payload: { title: string; subtitle?: string; slug: string; body: string; is_active?: boolean; show_in_footer?: boolean; display_order?: number }): Promise<{ id: string }> {
    return post<{ id: string }>({ resource: "pages" }, payload);
  },

  /** Update a page */
  updatePage(id: string, payload: Partial<{ title: string; subtitle: string; slug: string; body: string; is_active: boolean; show_in_footer: boolean; display_order: number }>): Promise<{ success: boolean }> {
    return requestWithFallback<{ success: boolean }>(
      { resource: "pages", id },
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
  },

  /** Delete a page */
  deletePage(id: string): Promise<{ success: boolean }> {
    return del<{ success: boolean }>({ resource: "pages", id });
  },

  // ─── Tags ───────────────────────────────────────────────────────────────────

  /** List all tags */
  getTags(): Promise<MongoTag[]> {
    return get<MongoTag[]>({ resource: "tags" });
  },

  /** Create a new tag */
  createTag(payload: { name: string; slug?: string; color?: string; description?: string }): Promise<{ id: string }> {
    return post<{ id: string }>({ resource: "tags" }, payload);
  },

  /** Update a tag */
  updateTag(id: string, payload: Partial<{ name: string; slug: string; color: string; description: string }>): Promise<{ success: boolean }> {
    return requestWithFallback<{ success: boolean }>(
      { resource: "tags", id },
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
  },

  /** Delete a tag */
  deleteTag(id: string): Promise<{ success: boolean }> {
    return del<{ success: boolean }>({ resource: "tags", id });
  },

  // ─── Live Updates ────────────────────────────────────────────────────────

  /** List all live updates */
  getLiveUpdates(): Promise<MongoLiveUpdate[]> {
    return get<MongoLiveUpdate[]>({ resource: "liveupdates" });
  },

  /** Get a single live update by id (includes body) */
  getLiveUpdateById(id: string): Promise<MongoLiveUpdate> {
    return get<MongoLiveUpdate>({ resource: "liveupdates", id });
  },

  /** Get a single live update by slug (includes body) */
  getLiveUpdateBySlug(slug: string): Promise<MongoLiveUpdate> {
    return get<MongoLiveUpdate>({ resource: "liveupdates", slug });
  },

  /** Create a new live update */
  createLiveUpdate(payload: CreateLiveUpdatePayload): Promise<{ id: string }> {
    return post<{ id: string }>({ resource: "liveupdates" }, payload);
  },

  /** Update a live update */
  updateLiveUpdate(id: string, payload: Partial<CreateLiveUpdatePayload>): Promise<{ success: boolean }> {
    return requestWithFallback<{ success: boolean }>(
      { resource: "liveupdates", id },
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
  },

  /** Delete a live update */
  deleteLiveUpdate(id: string): Promise<{ success: boolean }> {
    return del<{ success: boolean }>({ resource: "liveupdates", id });
  },

  // ─── Live Blog Entries ──────────────────────────────────────────────────

  /** Add an entry to a live update */
  addLiveEntry(liveUpdateId: string, payload: {
    content: string;
    images?: LivePhoto[];
    image_url?: string | null;
    image_alt?: string | null;
    author_ids?: string[];
    author_name?: string | null;
    is_pinned?: boolean;
    title?: string | null;
    label?: "breaking" | "developing" | null;
    image_caption?: string | null;
  }): Promise<{ success: boolean; entry: LiveBlogEntry }> {
    return post<{ success: boolean; entry: LiveBlogEntry }>(
      { resource: "liveupdates/entries", id: liveUpdateId },
      payload
    );
  },

  /** Delete an entry from a live update */
  deleteLiveEntry(liveUpdateId: string, entryId: string): Promise<{ success: boolean }> {
    return del<{ success: boolean }>({ resource: "liveupdates/entries", id: liveUpdateId, entry_id: entryId });
  },

  /** Update an entry */
  updateLiveEntry(liveUpdateId: string, entryId: string, payload: Partial<{
    content: string;
    images: LivePhoto[];
    image_url: string | null;
    image_alt: string | null;
    is_pinned: boolean;
    title: string | null;
    label: "breaking" | "developing" | null;
    image_caption: string | null;
    author_ids: string[];
    author_name: string | null;
  }>): Promise<{ success: boolean }> {
    return requestWithFallback<{ success: boolean }>(
      { resource: "liveupdates/entries", id: liveUpdateId, entry_id: entryId },
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
  },

  /** Poll for new entries (for auto-refresh) */
  pollLiveEntries(liveUpdateId: string, after?: string): Promise<{
    entries: LiveBlogEntry[];
    is_live: boolean;
    updated_at: string | null;
    summary: string;
    title: string;
  }> {
    const params: Record<string, string> = { resource: "liveupdates/entries", id: liveUpdateId };
    if (after) params.after = after;
    return get<{ entries: LiveBlogEntry[]; is_live: boolean; updated_at: string | null; summary: string; title: string }>(params);
  },

  // ─── Trash ──────────────────────────────────────────────────────────────────

  /** List trashed articles */
  getTrashedArticles(): Promise<(MongoArticle & { deleted_at: string | null })[]> {
    return get<(MongoArticle & { deleted_at: string | null })[]>({ resource: "trash" });
  },

  /** Restore a trashed article */
  restoreArticle(id: string): Promise<{ success: boolean }> {
    return requestWithFallback<{ success: boolean }>(
      { resource: "trash", id },
      { method: "PATCH" }
    );
  },

  /** Permanently delete a trashed article */
  permanentlyDeleteArticle(id: string): Promise<{ success: boolean }> {
    return del<{ success: boolean }>({ resource: "trash", id });
  },

  // ─── Settings ───────────────────────────────────────────────────────────────

  /** Get site settings */
  getSettings(): Promise<SiteSettings> {
    return get<SiteSettings>({ resource: "settings" });
  },

  /** Update site settings */
  updateSettings(payload: Partial<SiteSettings>): Promise<{ success: boolean }> {
    return requestWithFallback<{ success: boolean }>(
      { resource: "settings" },
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
  },
};
