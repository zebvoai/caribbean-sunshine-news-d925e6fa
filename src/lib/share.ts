// Share helpers that work on mobile (popup blockers, async clipboard limits).

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

// Open synchronously within the tap so mobile browsers don't block it.
// If the popup is blocked, navigate in the same tab (opens the app on mobile).
export function openShare(url: string) {
  const w = window.open(url, "_blank", "noopener,noreferrer");
  if (!w) window.location.href = url;
}

export const facebookShareUrl = (u: string) =>
  `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}`;

export const twitterShareUrl = (u: string, text: string) =>
  `https://twitter.com/intent/tweet?url=${encodeURIComponent(u)}&text=${encodeURIComponent(text)}`;
