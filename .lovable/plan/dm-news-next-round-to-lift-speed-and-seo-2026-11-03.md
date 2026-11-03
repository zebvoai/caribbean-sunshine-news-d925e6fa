# DM News: next round to lift speed and SEO

The score hasn't moved, so the first step is to check whether the earlier fixes are actually on dominicanews.dm. Most of them were only in the preview and needed a publish.

## Step 1: Confirm what's live (do this first)
- Check the live site's code for the earlier changes: no loading screen, the 15 KB logo, fonts loading early, ads and analytics delayed.
- If they're missing, the score is still measuring the old site. Publishing fixes that, with no new code needed.
- Run a real mobile test on the live homepage and one article, and record the score, LCP (how fast the main content shows), CLS (how much the page jumps) and TBT (how long the page is busy).

## Step 2: Speed up the main story image (High, about +5 points)
- Load the top homepage story image first and at full priority. Every other image waits until the reader scrolls to it.
- Serve a phone-sized version (about 800px wide, WebP) instead of the full upload.
- Do the same for the cover image on article pages.

## Step 3: Stop the page jumping (High, keeps CLS under 0.1)
- Reserve fixed space for the breaking-news bar, the weather strip, card images and ad slots, so content doesn't shift when they load.
- Make the fallback fonts the same size as the real fonts, so text doesn't reflow when the fonts arrive.

## Step 4: Less work on the first load (Medium, about +4 points)
- Split the homepage code further: the editor, admin screens, charts and share tools load only where they're used.
- Delay the weather and 3-day forecast fetch until the page has rendered.
- Remove libraries that are bundled but never used.

## Step 5: Ads without the slowdown (Medium)
- Load AdSense only when an ad slot is about to scroll into view, with a fixed-height box in place so nothing jumps.

## Step 6: SEO tidy-up (Medium)
- One clear H1 on every page (homepage, category, article, author, tag).
- Unique titles and descriptions on category, tag and author pages, kept within Google's length limits.
- Add width and height to every image, plus descriptive alt text where it's still missing.
- Check internal links for broken pages and fix or redirect them.
- Resubmit the sitemap in Google Search Console and Bing after publishing.

## Step 7: Measure again
- Publish, then run pagespeed.web.dev on mobile 3 times and use the middle score.
- If it's still under 90, fix the biggest item left in the report.

## Technical details
- Hero `<img>`: `fetchpriority="high"`, `loading="eager"`, `decoding="async"`, `srcset` via the storage render endpoint (`width=480/800/1200`, `format=webp`). Every other image is lazy.
- CLS: `aspect-ratio` on card and cover images, `min-height` on the ticker, info strip and ad slots; `size-adjust` fallback `@font-face` for Playfair Display and Source Sans 3.
- Bundle: inspect `vite build` output and add `manualChunks` for tiptap, recharts and the admin routes; defer the weather fetch with `requestIdleCallback`.
- AdSense: an IntersectionObserver per slot, injecting the script on first intersection.
- Files: `NewsCard.tsx`, `Index.tsx`, `ArticlePage.tsx`, `DominicaInfoStrip.tsx`, `index.css`, `vite.config.ts`, the ad component and the page Helmet blocks.
