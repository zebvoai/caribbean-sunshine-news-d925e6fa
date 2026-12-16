import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { newsSitemapResponse } from "./newsSitemap.ts";
const MONGO_API_URL = Deno.env.get("SUPABASE_URL")! + "/functions/v1/mongo-api";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function fetchResource(resource: string, extra: Record<string, string> = {}) {
  const params = new URLSearchParams({ resource, ...extra });
  const res = await fetch(`${MONGO_API_URL}?${params}`, {
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
    },
  });
  if (!res.ok) throw new Error(`News sitemap resource failed: ${res.status}`);
  return res.json();
}
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { ...corsHeaders, Allow: "GET, HEAD, OPTIONS" } });
  // Public output includes only published news; no caller identity is needed.
  const response = await newsSitemapResponse(req, fetchResource, corsHeaders);
  return req.method === "HEAD" ? new Response(null, { status: response.status, headers: response.headers }) : response;
});
