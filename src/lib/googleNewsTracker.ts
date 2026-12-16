import { isPreviewHost } from "@/lib/previewHost";
import type { CoveragePlacement } from "../../supabase/functions/google-news-tracker/tracker";

export type { CoveragePlacement };
export interface TrackerResult {
  status: "ok" | "not_connected" | "no_property" | "property_choice_needed";
  checkedAt?: string;
  range?: { startDate: string; endDate: string };
  firstIncompleteDate?: string | null;
  coverage?: CoveragePlacement[];
}

const DIRECT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-news-tracker`;
const PROXY = "/api/google-news-tracker";
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** Same-origin first on the live site (some networks block the backend host), direct otherwise. */
export async function fetchGoogleNewsPlacements(): Promise<TrackerResult> {
  const bases = typeof window !== "undefined" && isPreviewHost(window.location.hostname) ? [DIRECT] : [PROXY, DIRECT];
  let lastError: Error = new Error("Request failed");
  for (const base of bases) {
    try {
      const res = await fetch(base, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
      if (!(res.headers.get("content-type") || "").includes("application/json")) throw new Error(`Unexpected response (${res.status})`);
      const data = await res.json();
      if (!res.ok) throw new Error(res.status === 429 ? "Google is limiting requests right now. Try again in a few minutes." : data.error || `Request failed: ${res.status}`);
      return data as TrackerResult;
    } catch (err) {
      lastError = err as Error;
    }
  }
  throw lastError;
}
