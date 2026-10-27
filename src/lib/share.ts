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

// Reserve one tab synchronously. Passing noopener to window.open returns null
// even when the tab opens, which would incorrectly trigger a second navigation.
export function openShare(url: string) {
  const w = window.open("about:blank", "_blank");
  if (!w) {
    window.location.assign(url);
    return;
  }
  w.opener = null;
  w.location.replace(url);
}

export const facebookShareUrl = (u: string) =>
  `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}`;

export const twitterShareUrl = (u: string, text: string) =>
  `https://twitter.com/intent/tweet?url=${encodeURIComponent(u)}&text=${encodeURIComponent(text)}`;
