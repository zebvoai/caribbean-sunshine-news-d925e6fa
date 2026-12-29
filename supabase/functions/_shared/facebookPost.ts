import { getLivePhotos, type LivePhoto } from "./livePhotos.ts";
import { defaultSocialPlan, socialPostTiming, type SocialPlan } from "./socialPlan.ts";

/** Posts new live timeline entries and newly published articles to the newsroom's Facebook Page using the private Zernio project secret. */

const ZERNIO_URL = "https://api.zernio.com/v2";
const SITE_URL = "https://www.dominicanews.dm";
const MAX_PHOTOS = 10;
const PAGE_ID = "938215259383532";

export interface FacebookPostResult {
  status: "sending" | "scheduled" | "posted" | "unconfirmed" | "failed";
  url: string | null;
  error: string | null;
  providerPostId?: string;
  scheduledFor?: string;
}

interface Coverage { slug?: string; status?: string }
interface Entry {
  id: string;
  content?: string;
  title?: string | null;
  label?: string | null;
  images?: LivePhoto[];
  imageUrl?: string | null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

// An out-of-range entity is left as written rather than throwing and blocking the update.
const codePoint = (n: number, fallback: string) => (n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : fallback);

/** Readable plain text from stored entry HTML; embedded media blocks are left out. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(figure|script|style|iframe|video)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (m, n) => codePoint(Number(n), m))
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => codePoint(parseInt(n, 16), m))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
    .split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n\n");
}

/** Only updates on published coverage go to Facebook; drafts and scheduled coverage never do. */
export function shouldPostToFacebook(coverage: Coverage | null | undefined, entry: Entry): boolean {
  if (!coverage?.slug) return false;
  if ((coverage.status || "published") !== "published") return false;
  return !!(entry.title?.trim() || htmlToText(entry.content || ""));
}

export function buildFacebookPost(coverage: Coverage, entry: Entry) {
  const headline = entry.title?.trim() || "";
  let body = htmlToText(entry.content || "");
  // A leading heading that repeats the headline would otherwise show twice.
  const [first, ...rest] = body.split("\n\n");
  if (headline && first.trim() === headline) body = rest.join("\n\n");
  const prefix = entry.label === "breaking" ? "BREAKING: " : "";
  const link = `${SITE_URL}/live/${coverage.slug}#update-${entry.id}`;
  const parts = [
    headline ? `${prefix}${headline}` : "",
    body ? `${headline ? "" : prefix}${body}` : "",
    `Follow live updates: ${link}`,
  ].filter(Boolean);
  const mediaItems = getLivePhotos({ images: entry.images, image_url: entry.imageUrl })
    .slice(0, MAX_PHOTOS)
    .map((photo) => ({ type: "image" as const, url: photo.url, ...(photo.alt ? { altText: photo.alt } : {}) }));
  return { content: parts.join("\n\n"), mediaItems };
}

interface Deps {
  fetch: typeof fetch;
  zernioKey: string | undefined;
  sleep?: (ms: number) => Promise<void>;
  pollAttempts?: number;
  socialPlan?: SocialPlan;
}

const failed = (error: string): FacebookPostResult => ({ status: "failed", url: null, error: error.replace(/zernio/gi, "social publishing service").slice(0, 200) });

async function call(deps: Deps, path: string, init: RequestInit = {}) {
  // A hung request must not outlive the worker and leave the entry marked as still sending.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 10_000);
  const res = await deps.fetch(`${ZERNIO_URL}${path}`, {
    ...init,
    signal: abort.signal,
    headers: {
      Authorization: `Bearer ${deps.zernioKey}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  }).catch((e) => { clearTimeout(timer); throw e; });
  const text = await res.text().finally(() => clearTimeout(timer));
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON error body */ }
  if (!res.ok) {
    console.error(`Zernio request failed [${res.status}] ${path}: ${text.slice(0, 500)}`);
    throw new Error(json?.error?.message || json?.message || `Social publishing answered ${res.status}`);
  }
  return json;
}

async function publishOnce(deps: Deps, accountId: string, post: { content: string; mediaItems: unknown[] }, key: string, attempts: number): Promise<FacebookPostResult> {
  const created = await call(deps, "/posts", {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: JSON.stringify({
      content: post.content,
      ...(post.mediaItems.length ? { mediaItems: post.mediaItems } : {}),
      platforms: [{ platform: "facebook", accountId }],
      ...socialPostTiming(deps.socialPlan),
    }),
  });
  const postId = created?.id;
  if (!postId) return failed("Social publishing did not return a post");
  if ("scheduledFor" in socialPostTiming(deps.socialPlan)) return { status: "scheduled", url: null, error: null, providerPostId: postId, scheduledFor: new Date(`${deps.socialPlan!.scheduledFor}-04:00`).toISOString() };
  const sleep = deps.sleep || ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  for (let i = 0; i < attempts; i++) {
    await sleep(3000);
    // Once Zernio accepted the post, a failed status read must not be reported as a failed post.
    const job = await call(deps, `/jobs/job_post_${postId}`).catch(() => null);
    if (job?.status === "failed") return failed(job.errors?.[0]?.message || "Facebook refused the post");
    if (job?.status === "succeeded") {
      const saved = await call(deps, `/posts/${postId}`).catch(() => null);
      const leg = saved?.platforms?.[0];
      return { status: "posted", url: leg?.platformPostUrl || leg?.url || null, error: null };
    }
  }
  return { status: "unconfirmed", url: null, error: null };
}

/** Sends one prepared post. Never throws: a Facebook problem must not affect what was saved on the site. */
async function publish(post: { content: string; mediaItems: unknown[] }, key: string, deps: Deps): Promise<FacebookPostResult> {
  if (!deps.zernioKey) return failed("Social sharing is not configured");
  try {
    const accounts = await call(deps, `/accounts?platform=facebook&status=connected&search=${PAGE_ID}`);
    const rows = Array.isArray(accounts) ? accounts : Array.isArray(accounts?.data) ? accounts.data : [];
    const matches = rows.filter((account: any) => {
      const platformUserId = String(account.platformUserId || account.pageId || "");
      return (!account.platform || account.platform === "facebook")
        && (platformUserId === PAGE_ID || platformUserId.endsWith(`:${PAGE_ID}`))
        && (!account.status || account.status === "connected")
        && !account.needsReconnection;
    });
    const accountId = matches.length === 1 ? matches[0].id : null;
    if (!accountId) {
      console.error("Facebook account lookup did not find one active page", JSON.stringify({
        received: rows.length,
        matched: matches.length,
        accounts: rows.map((account: any) => ({ id: account.id, platformUserId: account.platformUserId, status: account.status, needsReconnection: account.needsReconnection })),
      }));
      return failed("The Dominica News Facebook Page is not connected, needs reconnecting, or appears more than once");
    }
    const attempts = deps.pollAttempts ?? 10;
    const result = await publishOnce(deps, accountId, post, key, attempts);
    // A photo Facebook rejects (too large, wrong format) must not stop the update itself.
    if (result.status === "failed" && post.mediaItems.length) {
      console.error(`Facebook post with photos failed for ${key}: ${result.error}; retrying as text`);
      return await publishOnce(deps, accountId, { content: post.content, mediaItems: [] }, `${key}-text`, Math.min(attempts, 8));
    }
    return result;
  } catch (e) {
    return failed(e instanceof Error ? e.message : "Facebook post failed");
  }
}

export function publishEntryToFacebook(coverage: Coverage, entry: Entry, deps: Deps): Promise<FacebookPostResult> {
  return publish(buildFacebookPost(coverage, entry), `live-entry-${entry.id}`, deps);
}

// ─── Articles ────────────────────────────────────────────────────────────────

/** Only articles published within this window are shared, so editing or backdating an old story never posts it. */
export const ARTICLE_SHARE_WINDOW_MS = 72 * 60 * 60 * 1000;
const STALE_SENDING_MS = 10 * 60 * 1000;

interface Article {
  socialPlan?: SocialPlan;
  slug?: string | null;
  title?: string | null;
  excerpt?: string | null;
  status?: string | null;
  isBreaking?: boolean;
  publishedAt?: Date | string | null;
  createdAt?: Date | string | null;
  deletedAt?: Date | string | null;
  facebook?: { status?: string; at?: Date | string | null } | null;
}

export interface ShareArticleOptions { manual?: boolean }

/** Automatic sharing is limited to recent stories; an explicit admin share may override the opt-out and age window. */
export function shouldShareArticle(article: Article | null | undefined, now = new Date(), options: ShareArticleOptions = {}): boolean {
  if (!article?.slug || !article.title?.trim()) return false;
  if (article.status !== "published" || article.deletedAt) return false;
  if (!options.manual && article.socialPlan?.facebook === false) return false;
  const published = article.publishedAt || article.createdAt;
  if (!options.manual && (!published || now.getTime() - new Date(published).getTime() > ARTICLE_SHARE_WINDOW_MS)) return false;
  const state = article.facebook?.status;
  if (!state || state === "failed") return true;
  // A share interrupted mid-send may be tried again; posted or unconfirmed ones never are.
  return state === "sending" && now.getTime() - new Date(article.facebook?.at || 0).getTime() > STALE_SENDING_MS;
}

/** A text post whose only link is the article, so Facebook builds the preview card with the featured image. */
export function buildArticlePost(article: Article) {
  const title = `${article.isBreaking ? "BREAKING: " : ""}${(article.title || "").trim()}`;
  const excerpt = htmlToText(article.excerpt || "");
  const link = `${SITE_URL}/news/${article.slug}`;
  return { content: [title, excerpt, `Read more: ${link}`].filter(Boolean).join("\n\n"), mediaItems: [] as unknown[] };
}

interface ArticleCollection {
  findOne(filter: unknown): Promise<any>;
  updateOne(filter: unknown, update: unknown): Promise<{ modifiedCount: number }>;
}

/**
 * Shares one article if it qualifies and records the outcome on it as `facebook`.
 * The claim is atomic, so publishing, the scheduler and a manual retry can never post the same article twice.
 */
export async function shareArticleToFacebook(articles: ArticleCollection, _id: unknown, deps: Deps, now = new Date(), options: ShareArticleOptions = {}): Promise<FacebookPostResult | null> {
  const article = await articles.findOne({ _id });
  if (!shouldShareArticle(article, now, options)) return null;
  const seen = article.facebook ? { "facebook.status": article.facebook.status, "facebook.at": article.facebook.at ?? null } : { facebook: null };
  const claim = await articles.updateOne({ _id, ...seen, status: "published", deletedAt: null }, { $set: { facebook: { status: "sending", url: null, error: null, at: now } } });
  if (claim.modifiedCount !== 1) return null;
  const socialPlan = options.manual
    ? { ...(article.socialPlan || defaultSocialPlan), facebook: true, scheduledFor: null }
    : article.socialPlan;
  // Facebook can take over a minute to confirm a link post, so articles wait longer than live updates.
  const result = await publish(buildArticlePost(article), `article-${String(_id)}`, { ...deps, socialPlan, pollAttempts: deps.pollAttempts ?? 40 });
  await articles.updateOne({ _id }, { $set: { facebook: { ...result, at: new Date() } } });
  return result;
}

/** Looks up a share that was sent but not confirmed in time, and records it as posted once Facebook has it. */
export async function confirmArticleShare(articles: ArticleCollection, _id: unknown, deps: Deps): Promise<FacebookPostResult | null> {
  const article = await articles.findOne({ _id });
  if (article?.facebook?.status !== "unconfirmed" || !article.slug) return null;
  try {
    const link = `${SITE_URL}/news/${article.slug}`;
    const posts = await call(deps, "/posts?limit=50");
    const leg = (posts?.data || [])
      .filter((p: any) => typeof p?.content === "string" && p.content.endsWith(link))
      .map((p: any) => p.platforms?.[0])
      .find((l: any) => l?.status === "published");
    if (!leg) return null;
    const result: FacebookPostResult = { status: "posted", url: leg.platformPostUrl || null, error: null };
    await articles.updateOne({ _id, "facebook.status": "unconfirmed" }, { $set: { facebook: { ...result, at: new Date() } } });
    return result;
  } catch {
    return null;
  }
}
