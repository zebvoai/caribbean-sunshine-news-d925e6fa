# Project rules

- Sitewide head tags in `index.html` carry `data-rh="true"` so per-route `<Helmet>` tags replace them instead of duplicating; keep that attribute on any sitewide tag a route may override.
- Crawlers that don't run JavaScript get prepared HTML from the `og-proxy` function (articles via `/news/:slug`, homepage via `?page=home`), routed by user-agent in `vercel.json`; unknown articles must return a real 404 there.
- Year-based event pages (`/dominica-carnival-2026`, `/wcmf-2026`, `/miss-dominica-2026`) are matched by the `/:eventSlug` route in `App.tsx`, because React Router v6 can't match partial segments like `/wcmf-:year`.
- The sitemap function pages through every published article (1,000 at a time) because the data API defaults to 50 results.
- Page titles go through `buildSeoTitle` (src/lib/seoTitle.ts) and the matching `seoTitle` in og-proxy, so browser and crawler titles stay within 60 characters.
- Article and live coverage social titles use the full headline independently of the shortened search title, so share previews are not pre-truncated.
- `api/og-meta.ts` passes the og-proxy status through unchanged, and og-proxy/sitemap return 503 on backend errors so crawlers never index placeholder or empty pages.
- Render inline article video HTML through ArticleVideoPlayer in InlineArticleBody, preserving sources, posters and captions without rewriting stored articles.
- Ad-free paths are decided by `isAdFreePath` (src/lib/adsControl.ts) and mirrored in the inline loader in `index.html`; change both together so ads never load on a page the app treats as ad-free.
- Sample or demo content is gated with `isPreviewHost` (src/lib/previewHost.ts), which is true only for editor previews and localhost; the older "lovable.app" host checks also match the published site, so never use them to hide content.
- Live timeline entries render through `LiveEntryCard`, with headline and body taken from `splitLiveEntry` (src/lib/liveEntry.ts) so entries without a stored headline still get one from a leading heading.
- LiveEntryCard photo previews use the shared Radix Dialog for focus management, Escape dismissal and compact uncropped thumbnails.
- Live coverage crawler requests use the live og-proxy branch via Vercel's /live/:slug rewrite; only published coverage is exposed, with self-referencing metadata and share-sized storage images.
- The live og-proxy branch emits LiveBlogPosting with stored coverage timestamps and timestamped BlogPosting entries; omit coverageEndTime while active so crawlers receive the real live status.

- Live entry galleries use `images` with per-photo url, alt and caption; normalize via `_shared/livePhotos.ts` with legacy single-photo fallback so older updates remain visible.
- Live entry bylines store selected author IDs in `authorIds`; mongo-api resolves their names from author profiles and keeps legacy `authorName` bylines readable.
- News sitemaps include published articles and live coverage within 48 hours of original publication, paginate all articles, split at 1,000 entries, and return 503 on read failures; never fabricate lastmod dates or refresh publication dates for new live entries.
- `google-news-tracker` takes no input and returns only appearance dates for published live pages, never Search Console click or impression figures, because the admin sign-in cannot be verified on the server.
- New live entries on published coverage are cross-posted to Facebook by `_shared/facebookPost.ts` through the direct Zernio API with the server-only `ZERNIO_API_KEY` project secret, after the response (`EdgeRuntime.waitUntil`) with the entry ID as idempotency key, so a social failure never blocks or duplicates an update; the outcome is stored on the entry as `facebook`.
- Articles are shared to Facebook only through `shareArticleToFacebook` (`_shared/facebookPost.ts`), called when an article first becomes published (mongo-api create/update, auto-publish); it claims the article atomically and sends a link-only text post so Facebook builds the preview from og-proxy, so edits and reruns never repost.
- X auto-posting uses `_shared/twitterPost.ts` with independent `twitter` state and X-specific idempotency keys, wired into the same first-publication paths as Facebook; separate results prevent one platform's failure from suppressing the other.
- CMS screens share one frame: `AdminPage`/`AdminPageHeader`/`AdminEmptyState` (src/components/admin/AdminPage.tsx) and the `.admin-page`, `.admin-title`, `.admin-subtitle` classes, so every admin screen keeps the same width, spacing and headings; sidebar badges come from `useAdminCounts`.
- New and repaired AI calls use the server-only Lovable AI Gateway SDK; require server-verifiable staff access before inference so public callers cannot spend workspace credits.

- SEO generation uses one password-verified `generate-seo` endpoint for both fields, AES-GCM one-hour sessions versioned to the current admin password, and atomic MongoDB sign-in counters; this preserves existing CMS login while protecting paid AI access.

- Long-headline confirmation reuses the server-verified CMS session and checks the private headline password without AI inference; it is an editorial UI exception, not a new staff role.

- CMS date pickers convert through `src/lib/dominicaTime.ts` (Dominica time ⇄ exact instant) before sending or showing a time, because the server reads a bare picker value as UTC.
- Browser calls to staff-only functions go through `withCmsSession` (src/lib/seoGenerator.ts), which renews a missing or expired CMS session once and retries, so editors never see a sign-in error mid-work.
- Staff-only functions without per-user accounts verify the one-hour CMS session (`_shared/cmsAccess.ts`, `x-cms-ai-token`) issued at sign-in; Image Backup uses it and reads stories from MongoDB, not the Cloud tables.
- Keep essential layout CSS blocking and fonts optional; delayed styling must not reflow visible content.

