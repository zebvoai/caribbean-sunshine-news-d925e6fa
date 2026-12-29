import { buildFacebookPost, htmlToText, shouldPostToFacebook, shouldShareArticle, type FacebookPostResult, type ShareArticleOptions } from "./facebookPost.ts";
import { defaultSocialPlan, socialPostTiming, type SocialPlan } from "./socialPlan.ts";

const BASE = "https://api.zernio.com/v2";
const USER_ID = "2029869568035037184";
const HANDLE = "dominicanewsdm";
interface Deps { fetch: typeof fetch; zernioKey?: string; sleep?: (ms: number) => Promise<void>; pollAttempts?: number; socialPlan?: SocialPlan }
interface Collection { findOne(filter: unknown): Promise<any>; updateOne(filter: unknown, update: unknown): Promise<{ modifiedCount: number }> }
type Result = FacebookPostResult & { providerPostId?: string };
const failure = (error: string): Result => ({ status: "failed", url: null, error: error.replace(/zernio/gi, "social publishing service").slice(0, 200) });

/** Conservative weighted budget (every Unicode codepoint counts as two); never split the canonical URL. */
export function conciseXCaption(headline: string, link: string): string {
  const clean = htmlToText(headline).replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();
  // URLs count as 23 on X. Reserve newline and ellipsis, using a conservative headline budget.
  const chars = Array.from(clean);
  const shortened = chars.length > 120 ? `${chars.slice(0, 119).join("").trimEnd()}…` : clean;
  return [shortened, link].filter(Boolean).join("\n\n");
}

export function buildXArticlePost(article: any) {
  return { content: conciseXCaption(`${article.isBreaking ? "BREAKING: " : ""}${article.title || ""}`, `https://www.dominicanews.dm/news/${article.slug}`), mediaItems: [] as unknown[] };
}
export function buildXEntryPost(coverage: any, entry: any) {
  const original = buildFacebookPost(coverage, entry);
  const headline = `${entry.label === "breaking" ? "BREAKING: " : ""}${entry.title?.trim() || htmlToText(entry.content || "").split("\n\n")[0] || "Live update"}`;
  return { content: conciseXCaption(headline, `https://www.dominicanews.dm/live/${coverage.slug}#update-${entry.id}`), mediaItems: original.mediaItems.slice(0, 4) };
}
export function shouldShareOnX(article: any, now = new Date(), options: ShareArticleOptions = {}) {
  return shouldShareArticle(article ? { ...article, socialPlan: article.socialPlan ? { ...article.socialPlan, facebook: article.socialPlan.twitter } : undefined, facebook: article.twitter } : article, now, options);
}

async function call(deps: Deps, path: string, init: RequestInit = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let res: Response;
  let text: string;
  try {
    res = await deps.fetch(`${BASE}${path}`, { ...init, signal: controller.signal, headers: { Authorization: `Bearer ${deps.zernioKey}`, "Content-Type": "application/json", ...init.headers } });
    text = await res.text();
  } finally {
    clearTimeout(timer);
  }
  let body: any;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!res.ok) throw new Error(body?.error?.message || body?.message || `Social publishing answered ${res.status}`);
  return body;
}

export async function publishOnX(post: { content: string; mediaItems: unknown[] }, key: string, deps: Deps): Promise<Result> {
  if (!deps.zernioKey) return failure("Social sharing is not configured");
  let providerPostId: string | undefined;
  try {
    const accounts = await call(deps, "/accounts?platform=twitter&status=connected&search=Dominicanewsdm");
    const rows = Array.isArray(accounts) ? accounts : Array.isArray(accounts?.data) ? accounts.data : [];
    const matches = rows.filter((a: any) => {
      const platformUserId = String(a.platformUserId || "").split(":").pop();
      const username = String(a.username || a.screenName || "").replace(/^@/, "").toLowerCase();
      return (!a.platform || a.platform === "twitter" || a.platform === "x")
        && platformUserId === USER_ID
        && username === HANDLE
        && (!a.status || a.status === "connected")
        && !a.needsReconnection;
    });
    if (matches.length !== 1) {
      console.error("X account lookup did not find one active account", JSON.stringify({
        received: rows.length,
        matched: matches.length,
        accounts: rows.map((a: any) => ({ id: a.id, platform: a.platform, platformUserId: a.platformUserId, username: a.username || a.screenName, status: a.status, needsReconnection: a.needsReconnection })),
      }));
      return failure("@Dominicanewsdm is not connected, needs reconnecting, or appears more than once");
    }
    const created = await call(deps, "/posts", { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify({ content: post.content, ...(post.mediaItems.length ? { mediaItems: post.mediaItems } : {}), platforms: [{ platform: "twitter", accountId: matches[0].id }], ...socialPostTiming(deps.socialPlan) }) });
    providerPostId = created?.id;
    if (!providerPostId) return { status: "unconfirmed", url: null, error: "Social publishing accepted the request without a post ID" };
    if ("scheduledFor" in socialPostTiming(deps.socialPlan)) return { status: "scheduled", url: null, error: null, providerPostId, scheduledFor: new Date(`${deps.socialPlan!.scheduledFor}-04:00`).toISOString() };
    for (let i = 0; i < (deps.pollAttempts ?? 10); i++) {
      await (deps.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms))))(3000);
      const saved = await call(deps, `/posts/${providerPostId}`).catch(() => null);
      const leg = saved?.platforms?.find((p: any) => p.platform === "twitter" && p.accountId === matches[0].id);
      if (leg?.status === "published") return { status: "posted", url: leg.platformPostUrl || leg.url || null, error: null, providerPostId };
      if (leg?.status === "failed") return { ...failure(typeof leg.error === "string" ? leg.error : leg.error?.message || "X refused the post"), providerPostId };
    }
    return { status: "unconfirmed", url: null, error: null, providerPostId };
  } catch (e) {
    // Once a provider ID exists, an unreadable status is not evidence that the post failed.
    if (providerPostId) return { status: "unconfirmed", url: null, error: null, providerPostId };
    return failure(e instanceof Error ? e.message : "X share failed");
  }
}

export async function shareArticleToX(articles: Collection, _id: unknown, deps: Deps, now = new Date(), options: ShareArticleOptions = {}): Promise<Result | null> {
  const article = await articles.findOne({ _id });
  if (!shouldShareOnX(article, now, options)) return null;
  const seen = article.twitter ? { "twitter.status": article.twitter.status, "twitter.at": article.twitter.at ?? null } : { twitter: null };
  const claim = await articles.updateOne({ _id, ...seen, status: "published", deletedAt: null }, { $set: { twitter: { status: "sending", url: null, error: null, at: now } } });
  if (claim.modifiedCount !== 1) return null;
  const socialPlan = options.manual
    ? { ...(article.socialPlan || defaultSocialPlan), twitter: true, scheduledFor: null }
    : article.socialPlan;
  const result = await publishOnX(buildXArticlePost(article), `x-article-${String(_id)}`, { ...deps, socialPlan });
  await articles.updateOne({ _id }, { $set: { twitter: { ...result, at: new Date() } } });
  return result;
}
export async function publishEntryToX(coverage: any, entry: any, deps: Deps): Promise<Result | null> {
  if (!shouldPostToFacebook(coverage, entry)) return null;
  return publishOnX(buildXEntryPost(coverage, entry), `x-live-entry-${entry.id}`, deps);
}
