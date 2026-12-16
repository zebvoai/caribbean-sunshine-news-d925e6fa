import type { VercelRequest, VercelResponse } from "@vercel/node";

// Call the dedicated og-proxy edge function (NOT mongo-api)
// because Supabase forces Content-Type: text/plain on all edge function responses.
// This Vercel function re-serves the HTML with the correct Content-Type: text/html.
const EDGE_FN_URL =
  "https://xqzffikjyrdmbuptreyj.supabase.co/functions/v1/og-proxy";
const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhxemZmaWtqeXJkbWJ1cHRyZXlqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzEzNTU4NjksImV4cCI6MjA4NjkzMTg2OX0.1qIIHa1ctA3kEG56IZCIK9Ul7PO6iZWV_pYKKHwsiVo";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const slug = req.query.slug as string | undefined;
  const page = req.query.page as string | undefined;
  if (!slug && page !== "home") {
    res.status(400).send("Missing slug");
    return;
  }

  try {
    const upstream = await fetch(
      page === "home" ? `${EDGE_FN_URL}?page=home` : `${EDGE_FN_URL}?slug=${encodeURIComponent(slug!)}${page === "live" ? "&page=live" : ""}`,
      {
        headers: {
          Authorization: `Bearer ${ANON_KEY}`,
        },
      }
    );
    const html = await upstream.text();

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    // Pass the real status through so crawlers never see a 200 for missing/failed pages.
    res.setHeader("Cache-Control", upstream.ok ? "public, s-maxage=300, max-age=60" : "no-store");
    if (!upstream.ok && upstream.headers.get("retry-after")) res.setHeader("Retry-After", upstream.headers.get("retry-after")!);
    res.status(upstream.status).send(html);
  } catch {
    res.status(500).send("OG proxy error");
  }
}
