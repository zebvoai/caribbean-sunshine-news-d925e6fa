import { validateSeoChoices, type SeoInput } from "../../supabase/functions/_shared/seoGeneration";

import { ADMIN_PASSWORD } from "./adminCredentials";

export const AI_SESSION_KEY = "cms_ai_session";
export class SeoGenerationError extends Error {
  constructor(message: string, public code?: string) { super(message); }
}
async function callGenerator(body: unknown, token?: string) {
  const hostname = window.location.hostname;
  const direct = hostname === "localhost" || hostname === "127.0.0.1" || /\.(lovable\.app|lovableproject\.com|lovableproject-dev\.com)$/.test(hostname);
  const url = direct ? `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-seo` : "/api/generate-seo";
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, ...(token ? { "x-cms-ai-token": token } : {}) },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => { throw new SeoGenerationError("AI returned an unreadable response. Your text has been kept."); });
  if (!response.ok || data.error) throw new SeoGenerationError(data.error || "Generation failed. Your text has been kept.", data.code);
  return data;
}
export async function unlockSeoAi(password: string): Promise<string> {
  const data = await callGenerator({ action: "unlock", password });
  if (typeof data.token !== "string" || !data.token) throw new SeoGenerationError("Admin verification did not complete.");
  sessionStorage.setItem(AI_SESSION_KEY, data.token);
  return data.token;
}
let renewing: Promise<string> | null = null;
/** Gets a fresh server session quietly. Only for a signed-in CMS user; simultaneous callers share one request. */
function renewCmsSession(): Promise<string> {
  if (sessionStorage.getItem("admin_authenticated") !== "true") {
    return Promise.reject(new SeoGenerationError("Please sign in to the CMS to continue. Your current text has been kept.", "auth_required"));
  }
  renewing ??= unlockSeoAi(ADMIN_PASSWORD).finally(() => { renewing = null; });
  return renewing;
}
/**
 * Runs a staff-only call with the server session, renewing it silently when it is
 * missing or has expired (sessions last one hour), so editors are never asked to sign in again.
 */
export async function withCmsSession<T>(call: (token: string) => Promise<T>): Promise<T> {
  const stored = sessionStorage.getItem(AI_SESSION_KEY);
  try { return await call(stored || await renewCmsSession()); }
  catch (error) {
    if (!stored || !(error instanceof SeoGenerationError) || error.code !== "auth_required") throw error;
    sessionStorage.removeItem(AI_SESSION_KEY);
    return call(await renewCmsSession());
  }
}
export async function generateArticleSeo(input: SeoInput) {
  return withCmsSession(async (token) => validateSeoChoices(await callGenerator({ action: "generate", ...input }, token), input.field || "title"));
}

export async function unlockLongHeadline(password: string) {
  const data = await withCmsSession((token) => callGenerator({ action: "unlock-headline", password }, token));
  if (data.unlocked !== true) throw new Error("Headline verification did not complete.");
}
