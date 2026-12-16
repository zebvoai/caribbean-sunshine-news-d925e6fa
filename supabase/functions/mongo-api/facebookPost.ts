import { getLivePhotos, type LivePhoto } from "../_shared/livePhotos.ts";

/** Posts a new live timeline entry to the newsroom's Facebook Page through the Zernio connection. */

const GATEWAY_URL = "https://connector-gateway.lovable.dev/udc_zernio/v2";
const SITE_URL = "https://www.dominicanews.dm";
const TEXT_LIMIT = 700;
const MAX_PHOTOS = 10;

export interface FacebookPostResult {
  status: "sending" | "posted" | "unconfirmed" | "failed";
  url: string | null;
  error: string | null;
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

function shorten(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > limit * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…";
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
    body ? `${headline ? "" : prefix}${shorten(body, TEXT_LIMIT)}` : "",
    `Follow live updates: ${link}`,
  ].filter(Boolean);
  const mediaItems = getLivePhotos({ images: entry.images, image_url: entry.imageUrl })
    .slice(0, MAX_PHOTOS)
    .map((photo) => ({ type: "image" as const, url: photo.url, ...(photo.alt ? { altText: photo.alt } : {}) }));
  return { content: parts.join("\n\n"), mediaItems };
}

interface Deps {
  fetch: typeof fetch;
  lovableKey: string | undefined;
  zernioKey: string | undefined;
  sleep?: (ms: number) => Promise<void>;
  pollAttempts?: number;
}

const failed = (error: string): FacebookPostResult => ({ status: "failed", url: null, error: error.slice(0, 200) });

async function call(deps: Deps, path: string, init: RequestInit = {}) {
  // A hung request must not outlive the worker and leave the entry marked as still sending.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 10_000);
  const res = await deps.fetch(`${GATEWAY_URL}${path}`, {
    ...init,
    signal: abort.signal,
    headers: {
      Authorization: `Bearer ${deps.lovableKey}`,
      "X-Connection-Api-Key": deps.zernioKey!,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  }).catch((e) => { clearTimeout(timer); throw e; });
  const text = await res.text().finally(() => clearTimeout(timer));
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON error body */ }
  if (!res.ok) {
    console.error(`Zernio request failed [${res.status}] ${path}: ${text.slice(0, 500)}`);
    throw new Error(json?.error?.message || json?.message || `Zernio answered ${res.status}`);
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
      publishNow: true,
    }),
  });
  const postId = created?.id;
  if (!postId) return failed("Zernio did not return a post");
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

/** Publishes one entry. Never throws: a Facebook problem must not affect the saved live update. */
export async function publishEntryToFacebook(coverage: Coverage, entry: Entry, deps: Deps): Promise<FacebookPostResult> {
  if (!deps.lovableKey || !deps.zernioKey) return failed("Zernio is not connected");
  try {
    const accounts = await call(deps, "/accounts?platform=facebook&status=connected");
    const accountId = accounts?.data?.[0]?.id;
    if (!accountId) return failed("No Facebook Page is connected in Zernio");
    const post = buildFacebookPost(coverage, entry);
    const key = `live-entry-${entry.id}`;
    const attempts = deps.pollAttempts ?? 10;
    const result = await publishOnce(deps, accountId, post, key, attempts);
    // A photo Facebook rejects (too large, wrong format) must not stop the update itself.
    if (result.status === "failed" && post.mediaItems.length) {
      console.error(`Facebook post with photos failed for entry ${entry.id}: ${result.error}; retrying as text`);
      return await publishOnce(deps, accountId, { content: post.content, mediaItems: [] }, `${key}-text`, Math.min(attempts, 8));
    }
    return result;
  } catch (e) {
    return failed(e instanceof Error ? e.message : "Facebook post failed");
  }
}
