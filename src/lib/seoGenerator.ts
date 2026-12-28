import { validateSeoChoices, type SeoInput } from "../../supabase/functions/_shared/seoGeneration";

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
export async function generateArticleSeo(input: SeoInput, token: string) {
  try { return validateSeoChoices(await callGenerator({ action: "generate", ...input }, token), input.field || "title"); }
  catch (error) {
    if (error instanceof SeoGenerationError && error.code === "auth_required") sessionStorage.removeItem(AI_SESSION_KEY);
    throw error;
  }
}

export async function unlockLongHeadline(password: string) {
  const token = sessionStorage.getItem(AI_SESSION_KEY);
  if (!token) throw new Error("Sign out and back in to verify your CMS access. Your text has been kept.");
  const data = await callGenerator({ action: "unlock-headline", password }, token);
  if (data.unlocked !== true) throw new Error("Headline verification did not complete.");
}
