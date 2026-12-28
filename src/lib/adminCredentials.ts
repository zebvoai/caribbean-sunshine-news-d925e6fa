// CMS sign-in values, checked in the browser by owner decision (see memory auth/admin-authentication).
const FALLBACK_ADMIN_LOGIN_ID = "admin@dominicanews.com";
const FALLBACK_ADMIN_PASSWORD = "LWSHIIORZAXA";

export const ADMIN_LOGIN_ID =
  (import.meta.env.VITE_ADMIN_LOGIN_ID ?? import.meta.env.VITE_ADMIN_EMAIL ?? FALLBACK_ADMIN_LOGIN_ID).trim();
export const ADMIN_PASSWORD = (import.meta.env.VITE_ADMIN_PASSWORD ?? FALLBACK_ADMIN_PASSWORD).trim();
