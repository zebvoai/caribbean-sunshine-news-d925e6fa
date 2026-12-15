/** Ads run everywhere except the admin panel (/admin and everything under it). */
export function isAdFreePath(pathname: string): boolean {
  return /^\/admin(\/|$)/.test(pathname);
}

type AdsWindow = Window & {
  adsbygoogle?: unknown[] & { pauseAdRequests?: number };
  __loadAds?: () => void;
};

/** Pause and hide ads on ad-free pages; resume (and load, if not yet loaded) elsewhere. */
export function applyAdsForPath(pathname: string): void {
  const w = window as AdsWindow;
  const adFree = isAdFreePath(pathname);
  document.documentElement.classList.toggle("no-ads", adFree);
  w.adsbygoogle = w.adsbygoogle || [];
  w.adsbygoogle.pauseAdRequests = adFree ? 1 : 0;
  if (!adFree) w.__loadAds?.();
}
