# Project rules

- Sitewide head tags in `index.html` carry `data-rh="true"` so per-route `<Helmet>` tags replace them instead of duplicating; keep that attribute on any sitewide tag a route may override.
- Crawlers that don't run JavaScript get prepared HTML from the `og-proxy` function (articles via `/news/:slug`, homepage via `?page=home`), routed by user-agent in `vercel.json`; unknown articles must return a real 404 there.
- Year-based event pages (`/dominica-carnival-2026`, `/wcmf-2026`, `/miss-dominica-2026`) are matched by the `/:eventSlug` route in `App.tsx`, because React Router v6 can't match partial segments like `/wcmf-:year`.
- The sitemap function pages through every published article (1,000 at a time) because the data API defaults to 50 results.
