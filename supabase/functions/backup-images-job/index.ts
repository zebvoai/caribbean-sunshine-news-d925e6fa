// Backfills existing images to the backup Supabase storage and tracks progress
// in the public.backup_jobs table. Uses EdgeRuntime.waitUntil() so processing
// continues server-side even after the browser disconnects/refreshes.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { MongoClient } from "npm:mongodb@6";
import { verifyAiSession } from "../_shared/cmsAccess.ts";
import { extractImageUrls } from "./imageUrls.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cms-ai-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const BUCKET = "article-images-backup";
const PROCESS_BUDGET_MS = 100_000; // self-relay before hitting the 150s function cap

const BACKUP_URL = Deno.env.get("BACKUP_STORAGE_URL");
const BACKUP_KEY = Deno.env.get("BACKUP_STORAGE_SERVICE_ROLE_KEY");
const PRIMARY_URL = Deno.env.get("SUPABASE_URL")!;
const PRIMARY_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const FUNCTION_URL = `${PRIMARY_URL}/functions/v1/backup-images-job`;

const primary = createClient(PRIMARY_URL, PRIMARY_KEY, {
  auth: { persistSession: false },
});

function backupClient() {
  if (!BACKUP_URL || !BACKUP_KEY) throw new Error("Backup credentials missing");
  return createClient(BACKUP_URL, BACKUP_KEY, { auth: { persistSession: false } });
}

let bucketEnsured = false;
// deno-lint-ignore no-explicit-any
async function ensureBucket(b: any) {
  if (bucketEnsured) return;
  const { data } = await b.storage.getBucket(BUCKET);
  if (!data) {
    await b.storage.createBucket(BUCKET, {
      public: true,
      fileSizeLimit: 25 * 1024 * 1024,
    });
  }
  bucketEnsured = true;
}

let mongo: Promise<MongoClient> | undefined;
async function getDb() {
  const uri = Deno.env.get("MONGODB_URI");
  if (!uri) throw new Error("Article storage is not configured");
  mongo ??= new MongoClient(uri).connect().catch((error) => { mongo = undefined; throw error; });
  return (await mongo).db("test");
}

// Every image the site's stories and author profiles use. Stories live in MongoDB.
async function collectAllImageUrls(): Promise<{ url: string; context: string }[]> {
  const db = await getDb();
  const out = new Map<string, string>();
  const add = (url: string, context: string) => { if (!out.has(url)) out.set(url, context); };
  const articles = db.collection("articles").find({}, { projection: { featuredImage: 1, content: 1 } });
  for await (const a of articles) {
    for (const url of extractImageUrls(a.featuredImage, "")) add(url, "article-cover");
    for (const url of extractImageUrls(null, a.content)) add(url, "article-body");
  }
  const authors = db.collection("authors").find({}, { projection: { avatarUrl: 1, avatar: 1 } });
  for await (const a of authors) {
    for (const url of extractImageUrls(a.avatarUrl || a.avatar, "")) add(url, "author-avatar");
  }
  return [...out].map(([url, context]) => ({ url, context }));
}

// Already-mirrored addresses, read a page at a time (each response is capped at 1,000 rows).
async function mirroredUrls(): Promise<Set<string>> {
  const done = new Set<string>();
  let last: string | null = null;
  for (;;) {
    let q = primary.from("image_backups").select("id, primary_url").order("id").limit(1000);
    if (last) q = q.gt("id", last);
    const { data, error } = await q;
    if (error) throw new Error(`Could not read the backup list: ${error.message}`);
    if (!data?.length) break;
    data.forEach((r: any) => done.add(r.primary_url));
    last = data[data.length - 1].id;
  }
  return done;
}

async function pendingUrls() {
  const all = await collectAllImageUrls();
  if (all.length === 0) return [];
  const done = await mirroredUrls();
  return all.filter((x) => !done.has(x.url));
}

function pathFromUrl(url: string): string {
  // If it lives in the primary Supabase storage, reuse the path.
  const marker = "/storage/v1/object/public/";
  const idx = url.indexOf(marker);
  if (idx >= 0) {
    const rest = url.slice(idx + marker.length); // e.g. article-images/articles/xxx.jpg
    const slash = rest.indexOf("/");
    if (slash > 0) return `backfill/${rest.slice(slash + 1)}`;
  }
  // Otherwise hash the URL for a stable filename.
  const ext = (url.split("?")[0].split(".").pop() || "img").slice(0, 5);
  const hash = btoa(unescape(encodeURIComponent(url)))
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 32);
  return `backfill/external/${hash}.${ext}`;
}

async function appendError(jobId: string, msg: string) {
  const { data } = await primary
    .from("backup_jobs").select("errors").eq("id", jobId).maybeSingle();
  const errs = Array.isArray(data?.errors) ? data!.errors : [];
  errs.push({ at: new Date().toISOString(), msg });
  await primary.from("backup_jobs").update({
    errors: errs.slice(-50),
  }).eq("id", jobId);
}

async function processOne(
  jobId: string,
  item: { url: string; context: string },
) {
  await primary.from("backup_jobs").update({
    current_item: item.url,
    updated_at: new Date().toISOString(),
  }).eq("id", jobId);

  // Skip if already mirrored (race-safe)
  const { data: existing } = await primary
    .from("image_backups").select("id").eq("primary_url", item.url).maybeSingle();
  if (existing) {
    const { data: job } = await primary.from("backup_jobs")
      .select("processed, skipped").eq("id", jobId).maybeSingle();
    await primary.from("backup_jobs").update({
      processed: (job?.processed ?? 0) + 1,
      skipped: (job?.skipped ?? 0) + 1,
      updated_at: new Date().toISOString(),
    }).eq("id", jobId);
    return true;
  }

  try {
    const resp = await fetch(item.url, { redirect: "follow", signal: AbortSignal.timeout(20_000) });
    if (!resp.ok) throw new Error(`Fetch ${resp.status}`);
    const contentType =
      resp.headers.get("content-type")?.split(";")[0] || "image/jpeg";
    const bytes = new Uint8Array(await resp.arrayBuffer());
    const path = pathFromUrl(item.url);

    const b = backupClient();
    await ensureBucket(b);
    const { error: upErr } = await b.storage.from(BUCKET).upload(path, bytes, {
      contentType, upsert: true, cacheControl: "3600",
    });
    if (upErr) throw new Error(`Upload: ${upErr.message}`);

    const { data: pub } = b.storage.from(BUCKET).getPublicUrl(path);

    await primary.from("image_backups").insert({
      primary_url: item.url,
      backup_url: pub.publicUrl,
      backup_path: path,
      context: item.context,
      content_type: contentType,
      size_bytes: bytes.length,
    });

    const { data: job } = await primary.from("backup_jobs")
      .select("processed, succeeded").eq("id", jobId).maybeSingle();
    await primary.from("backup_jobs").update({
      processed: (job?.processed ?? 0) + 1,
      succeeded: (job?.succeeded ?? 0) + 1,
      updated_at: new Date().toISOString(),
    }).eq("id", jobId);
    return true;
  } catch (err) {
    await appendError(jobId, `${item.url}: ${(err as Error).message}`);
    const { data: job } = await primary.from("backup_jobs")
      .select("processed, failed").eq("id", jobId).maybeSingle();
    await primary.from("backup_jobs").update({
      processed: (job?.processed ?? 0) + 1,
      failed: (job?.failed ?? 0) + 1,
      updated_at: new Date().toISOString(),
    }).eq("id", jobId);
    return false;
  }
}

async function relay(jobId: string, failed: string[]) {
  // Fire-and-forget HTTP self-invocation so processing continues after wall-time cap.
  try {
    await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": ANON_KEY,
        "Authorization": `Bearer ${PRIMARY_KEY}`,
        "x-internal-relay": "1",
      },
      body: JSON.stringify({ action: "resume", jobId, failed }),
    });
  } catch (e) {
    console.error("relay failed", e);
  }
}

// `alreadyFailed` holds images that could not be copied earlier in this job, so a relayed
// run only handles untried images and the job always ends. They stay pending for the next backup.
async function processLoop(jobId: string, alreadyFailed: string[] = []) {
  const failed = new Set(alreadyFailed);
  const started = Date.now();
  try {
    // One pass over the pending list per run; a relay picks up whatever is left.
    const pending = (await pendingUrls()).filter((x) => !failed.has(x.url));
    const { data: job } = await primary.from("backup_jobs")
      .select("processed").eq("id", jobId).maybeSingle();
    await primary.from("backup_jobs").update({
      total: (job?.processed ?? 0) + pending.length,
      updated_at: new Date().toISOString(),
    }).eq("id", jobId);

    for (const item of pending) {
      if (Date.now() - started >= PROCESS_BUDGET_MS) {
        await relay(jobId, [...failed]);
        return;
      }
      if (!(await processOne(jobId, item))) failed.add(item.url);
    }
    await primary.from("backup_jobs").update({
      status: "completed",
      current_item: null,
      finished_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("id", jobId);
  } catch (err) {
    console.error("[backup-images-job] run failed", err);
    await appendError(jobId, (err as Error).message);
    await primary.from("backup_jobs").update({
      status: "failed", current_item: null,
      finished_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq("id", jobId);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const action = body?.action ?? "status";

    // Internal relay path (no user auth required, uses service role bearer)
    if (action === "resume") {
      const auth = req.headers.get("authorization") ?? "";
      if (auth !== `Bearer ${PRIMARY_KEY}`) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const jobId = body.jobId as string;
      // @ts-ignore EdgeRuntime exists in Supabase Deno
      EdgeRuntime.waitUntil(processLoop(jobId, Array.isArray(body.failed) ? body.failed.filter((u: unknown) => typeof u === "string") : []));
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Staff path — the CMS has no per-user accounts, so the caller proves the admin
    // password through the one-hour session issued at CMS sign-in.
    const sessionOk = verifyAiSession(
      req.headers.get("x-cms-ai-token") || "",
      Deno.env.get("CMS_ADMIN_PASSWORD") || "",
      Deno.env.get("CMS_AI_SESSION_SECRET") || "",
    );
    if (!sessionOk) {
      return new Response(JSON.stringify({ error: "Sign out and back in to use Image Backup.", code: "auth_required" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!["status", "start", "preview"].includes(action)) {
      return new Response(JSON.stringify({ error: "Unknown action" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "status") {
      const { data: job } = await primary.from("backup_jobs")
        .select("*").order("started_at", { ascending: false }).limit(1).maybeSingle();
      // A run that stopped reporting for 5 minutes has died; say so instead of "running" forever.
      if (job?.status === "running" && Date.now() - new Date(job.updated_at).getTime() > 5 * 60 * 1000) {
        job.status = "failed";
        await primary.from("backup_jobs").update({ status: "failed", finished_at: new Date().toISOString() }).eq("id", job.id);
      }
      const { count: backedUpCount } = await primary
        .from("image_backups").select("*", { count: "exact", head: true });
      return new Response(JSON.stringify({ job, backedUpCount }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "start") {
      // Mark any orphan running jobs as failed
      await primary.from("backup_jobs").update({
        status: "failed", finished_at: new Date().toISOString(),
      }).eq("status", "running");

      const pending = await pendingUrls();
      const { data: job, error } = await primary.from("backup_jobs").insert({
        status: "running", total: pending.length,
      }).select("id").single();
      if (error) throw error;

      // @ts-ignore
      EdgeRuntime.waitUntil(processLoop(job.id));

      return new Response(JSON.stringify({ jobId: job.id, total: pending.length }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "preview") {
      const pending = await pendingUrls();
      return new Response(JSON.stringify({
        pendingCount: pending.length,
        sample: pending.slice(0, 10),
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[backup-images-job] error", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
