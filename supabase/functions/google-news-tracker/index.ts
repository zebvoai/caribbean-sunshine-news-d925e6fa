import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { SITE_URL, SURFACES, buildPlacements, dateRange, publishedCoverage, resolveProperty, type AnalyticsRow, type SurfaceKey } from "./tracker.ts";

// The admin sign-in is checked in the browser only, so this function cannot tell an editor from
// anyone else. It therefore takes no input, and returns only whether already-public live pages
// have appeared on Google and on which days: never click or impression figures.
const GATEWAY = "https://connector-gateway.lovable.dev/google_search_console";
const MONGO_API_URL = Deno.env.get("SUPABASE_URL")! + "/functions/v1/mongo-api";
const CACHE_MS = 2 * 60 * 1000;
let cached: { at: number; body: string } | null = null;

class ProviderError extends Error {
  constructor(public status: number, public details: string) { super(`Search Console request failed [${status}]`); }
}

function json(body: unknown, status = 200) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function gsc(path: string, init: RequestInit = {}) {
  const res = await fetch(`${GATEWAY}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${Deno.env.get("LOVABLE_API_KEY")}`,
      "X-Connection-Api-Key": Deno.env.get("GOOGLE_SEARCH_CONSOLE_API_KEY")!,
      "Content-Type": "application/json",
    },
  });
  if (!res.ok) {
    const details = await res.text();
    console.error(`Search Console request failed [${res.status}]: ${details}`);
    throw new ProviderError(res.status, details);
  }
  return res.json();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (cached && Date.now() - cached.at < CACHE_MS) return json(cached.body);
  if (!Deno.env.get("LOVABLE_API_KEY") || !Deno.env.get("GOOGLE_SEARCH_CONSOLE_API_KEY")) {
    return json({ status: "not_connected" });
  }

  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const listRes = await fetch(`${MONGO_API_URL}?resource=liveupdates`, { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } });
    if (!listRes.ok) throw new Error(`Live coverage read failed: ${listRes.status}`);
    const coverage = publishedCoverage(await listRes.json());

    const sites = await gsc("/webmasters/v3/sites");
    const property = resolveProperty(sites.siteEntry || [], `${SITE_URL}/`);
    if (property.status === "none") return json({ status: "no_property" });
    if (property.status === "multiple") return json({ status: "property_choice_needed" });

    const range = dateRange(Date.now());
    const rowsBySurface: Partial<Record<SurfaceKey, AnalyticsRow[]>> = {};
    let firstIncompleteDate: string | null = null;
    await Promise.all(SURFACES.map(async ({ key, type }) => {
      const data = await gsc(`/webmasters/v3/sites/${encodeURIComponent(property.siteUrl)}/searchAnalytics/query`, {
        method: "POST",
        body: JSON.stringify({
          ...range, type, dataState: "all", dimensions: ["page", "date"], rowLimit: 5000,
          dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "contains", expression: "/live/" }] }],
        }),
      });
      rowsBySurface[key] = data.rows || [];
      const incomplete = data.metadata?.firstIncompleteDate;
      if (typeof incomplete === "string" && (!firstIncompleteDate || incomplete < firstIncompleteDate)) firstIncompleteDate = incomplete.slice(0, 10);
    }));

    const body = JSON.stringify({
      status: "ok", checkedAt: new Date().toISOString(), range, firstIncompleteDate,
      coverage: buildPlacements(coverage, rowsBySurface),
    });
    cached = { at: Date.now(), body };
    return json(body);
  } catch (err) {
    if (err instanceof ProviderError) return json({ error: "Search Console request failed", status: err.status, details: err.details }, err.status === 429 ? 429 : 502);
    console.error("google-news-tracker failed:", err);
    return json({ error: "Could not check Google right now" }, 503);
  }
});
