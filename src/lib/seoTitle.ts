export const SITE_SUFFIX = " | Dominica News";
const MAX_TITLE = 60;

/**
 * Builds a page <title> of at most 60 characters including the brand suffix.
 * Long headlines are cut at a word boundary and marked with an ellipsis.
 */
export function buildSeoTitle(raw: string): string {
  const base = (raw || "").trim();
  if (!base) return "Dominica News";
  if (base.includes("Dominica News") && base.length <= MAX_TITLE) return base;
  const room = MAX_TITLE - SITE_SUFFIX.length; // 44
  if (base.length <= room) return base + SITE_SUFFIX;
  const cut = base.slice(0, room - 1);
  const sp = cut.lastIndexOf(" ");
  const trimmed = (sp > 28 ? cut.slice(0, sp) : cut).replace(/[\s,:;\-–]+$/, "");
  return `${trimmed}…${SITE_SUFFIX}`;
}
