import { corsHeaders as baseCors } from "npm:@supabase/supabase-js@2/cors";
import { streamChatCompletion, GatewayError } from "npm:@lovable.dev/ai-gateway@0.4.1";
import type {} from "../_shared/ai-gateway/models.d.ts";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "npm:zod@3.25.76";
import { MongoClient } from "npm:mongodb@6";
import { plainArticleText, generateValidatedSeoChoices } from "../_shared/seoGeneration.ts";
import { issueAiSession, matchesPassword, verifyAiSession } from "../_shared/cmsAccess.ts";

const corsHeaders = { ...baseCors, "Access-Control-Allow-Headers": `${baseCors["Access-Control-Allow-Headers"]}, x-cms-ai-token`, "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const unlockInput = z.object({ action: z.literal("unlock"), password: z.string().min(1).max(512) }).strict();
const headlineInput = z.object({ action: z.literal("unlock-headline"), password: z.string().min(1).max(512) }).strict();
const generateInput = z.object({ action: z.literal("generate").default("generate"), field: z.enum(["title", "description"]).default("title"), title: z.string().max(1000).default(""), excerpt: z.string().max(5000).default(""), body: z.string().max(200000).default("") }).strict();
let client: Promise<MongoClient> | undefined;
async function attemptsCollection() {
  const uri = Deno.env.get("MONGODB_URI");
  if (!uri) throw new Error("Access verification is temporarily unavailable.");
  client ??= new MongoClient(uri).connect().catch((error) => { client = undefined; throw error; });
  return (await client).db("test").collection<{ _id: string; attempts: number; windowStart: Date }>("cms_ai_signin_attempts");
}
async function takeAttempt(key: string, limit: number, windowMs: number) {
  const collection = await attemptsCollection();
  const expired = { $lt: [{ $ifNull: ["$windowStart", new Date(0)] }, new Date(Date.now() - windowMs)] };
  const row = await collection.findOneAndUpdate({ _id: key }, [{ $set: {
    attempts: { $cond: [expired, 1, { $add: [{ $ifNull: ["$attempts", 0] }, 1] }] },
    windowStart: { $cond: [expired, "$$NOW", "$windowStart"] },
  } }], { upsert: true, returnDocument: "after" });
  return !!row && row.attempts <= limit;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const password = Deno.env.get("CMS_ADMIN_PASSWORD") || "";
    const sessionSecret = Deno.env.get("CMS_AI_SESSION_SECRET") || "";
    if (password.length < 12 || sessionSecret.length < 32) return json({ error: "Save your existing admin password privately in Project Settings → Secrets as CMS_ADMIN_PASSWORD (at least 12 characters).", code: "setup_required" }, 503);
    const raw = await req.json();
    if (raw?.action === "unlock") {
      const input = unlockInput.safeParse(raw);
      if (!input.success) return json({ error: "Enter your admin password." }, 400);
      const addressKey = `shared:cms-ai:${req.headers.get("cf-connecting-ip") || "none"}`;
      if (!await takeAttempt(addressKey, 30, 15 * 60 * 1000) || !await takeAttempt("shared:cms-ai", 3000, 60 * 60 * 1000)) return json({ error: "Too many sign-in attempts. Try again later." }, 429);
      if (!matchesPassword(input.data.password.trim(), password.trim())) return json({ error: "Incorrect admin password.", code: "auth_required" }, 401);
      const collection = await attemptsCollection();
      await collection.deleteOne({ _id: addressKey });
      await collection.updateOne({ _id: "shared:cms-ai" }, [{ $set: { attempts: { $max: [0, { $subtract: ["$attempts", 1] }] } } }]);
      return json({ token: issueAiSession(password, sessionSecret) });
    }
    if (!verifyAiSession(req.headers.get("x-cms-ai-token") || "", password, sessionSecret)) return json({ error: "Confirm your existing admin password to use AI.", code: "auth_required" }, 401);
    if (raw?.action === "unlock-headline") {
      const input = headlineInput.safeParse(raw);
      if (!input.success) return json({ error: "Enter the headline password." }, 400);
      const expected = Deno.env.get("LONG_HEADLINE_PASSWORD") || "";
      if (!expected) return json({ error: "Headline password is not configured." }, 503);
      const digest = (value: string) => createHash("sha256").update(value).digest();
      if (!timingSafeEqual(digest(input.data.password), digest(expected))) return json({ error: "Incorrect headline password." }, 403);
      return json({ unlocked: true });
    }
    const parsed = generateInput.safeParse(raw);
    if (!parsed.success) return json({ error: "Article text is missing or too long." }, 400);
    const input = parsed.data;
    if (!(input.title + input.excerpt + plainArticleText(input.body)).trim()) return json({ error: "Add article body, title or excerpt first." }, 400);
    try {
    const output = await generateValidatedSeoChoices(input, async (messages) => {
    const stream = await streamChatCompletion({
      model: "google/gemini-3-flash-preview",
      messages,
      response_format: { type: "json_schema", json_schema: { name: "article_seo", strict: true, schema: {
        type: "object", properties: { choices: { type: "array", minItems: 5, maxItems: 5, items: { type: "string", minLength: input.field === "title" ? 30 : 120, maxLength: input.field === "title" ? 60 : 160 } } }, required: ["choices"], additionalProperties: false,
      } } },
    });
    let content = "";
    let completed = false;
    for await (const event of stream) {
      if ("error" in event) throw new Error("AI could not complete this request. Your text has been kept.");
      for (const choice of event.choices || []) {
        if (choice.delta?.refusal || choice.finish_reason === "content_filter") throw new Error("AI could not generate this content. Your text has been kept.");
        content += choice.delta?.content || "";
        if (choice.finish_reason === "stop") completed = true;
        else if (choice.finish_reason) throw new Error("AI did not finish generating. Your text has been kept.");
      }
    }
    if (!completed) throw new Error("AI did not finish generating. Your text has been kept.");
    return content;
    });
    return json(output);
    } catch (error) {
      if (error instanceof GatewayError) throw error;
      return json({ error: error instanceof SyntaxError ? "AI returned an unreadable result. Your text has been kept." : error instanceof Error ? error.message : "AI returned an invalid result. Your text has been kept." }, 502);
    }
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("SEO AI failure", { code: error.code, status: error.httpStatus, outcome: error.outcome, ids: error.ids });
      const message = error.httpStatus === 402 ? "Lovable AI credits are unavailable. Check your AI usage and credits." : error.httpStatus === 429 ? "Lovable AI is busy. Try again later." : "Lovable AI could not complete this request. Your text has been kept; no automatic retry was made.";
      return json({ error: message }, error.httpStatus === 402 ? 402 : error.httpStatus === 429 ? 429 : 502);
    }
    return json({ error: error instanceof SyntaxError ? "Invalid request." : "Generation could not complete. Your current text has been kept." }, error instanceof SyntaxError ? 400 : 500);
  }
});
