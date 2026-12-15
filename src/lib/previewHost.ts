const SUFFIX = /\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/;
const LIVE_SUFFIX = /\.(lovableproject\.com|lovableproject-dev\.com)$/;

/**
 * True only for the editor preview and local development, never for the published
 * site or the custom domain. Used to keep sample content away from real readers.
 */
export function isPreviewHost(hostname: string): boolean {
  const host = (hostname || "").toLowerCase();
  if (host === "localhost" || host === "127.0.0.1") return true;
  if (LIVE_SUFFIX.test(host)) return true;
  if (!SUFFIX.test(host)) return false;
  const first = host.split(".")[0];
  return (
    /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(first) ||
    /^project--[0-9a-f-]{36}-dev$/.test(first) ||
    /^live--[0-9a-f-]{36}(?:-thr[_-][a-z0-9]+)?$/.test(first)
  );
}
