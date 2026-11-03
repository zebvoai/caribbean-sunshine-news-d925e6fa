# Get DM News to a mobile Performance score of 90+

Your screenshot shows Performance at 59. Accessibility (93), Best Practices (100) and SEO (100) are already good, so this plan targets Performance only. The quick fixes from earlier (fonts, delayed ads and analytics, lazy images) are in the preview but not published yet, so the 59 doesn't include them.

## Main reasons the score is low

1. **A loading screen covers the site for about 2 seconds on every first visit.** Google's test is always a first visit, so it waits through this screen every time, and the "main content shown" timer can't finish until it's gone. This is the biggest single cost.
2. **The loading-screen logo is a 232 KB image,** heavy for a phone just to show a logo.
3. **The site downloads all its other pages in the background** (31 extra files) about 2.5 seconds after load. During Google's test this competes with the homepage and adds time where the page is busy and can't respond to taps.
4. **The main app file is large** (134 KB compressed) because the admin area, text editor and charts code are mixed into shared files.
5. **The first story image isn't resized for phones,** so mobile downloads full-size photos.
6. **Some content jumps around** while it loads (the info strip, the breaking-news bar, ad spaces).

## Plan, in priority order

**Step 1: Remove the forced 2-second loading screen (High, about +15 to 25 points)**
- Show the homepage straight away. If you want to keep some branding, show the logo only when the page is genuinely still loading, and never over finished content.

**Step 2: Shrink the logo (High, about +2 points)**
- Convert the 232 KB logo to WebP or SVG at the size it's shown (aiming for under 20 KB), in the header, the footer and anywhere else it's used.

**Step 3: Make background page loading gentler (High, about +3 to 6 points)**
- Stop downloading every page in the background. Only load a page in advance when the reader hovers over or scrolls near a link to it, which already works today.
- Never load admin pages in advance for readers.

**Step 4: Split the app into smaller pieces (High, about +5 to 8 points)**
- Separate the admin area, text editor and charts into their own downloads so readers never load them.
- Make sure the homepage only loads what the first screen needs.

**Step 5: Speed up the main story image (Medium, about +4 to 6 points)**
- Ask the image service for phone-sized WebP versions of the first story's image, at around 480, 800 and 1200 pixels wide.
- Load that image first, and keep every other image lazy (already done).

**Step 6: Stop the page jumping (Medium, needed to stay above 90)**
- Reserve fixed space for the info strip, the breaking-news bar, the news card images and the ad spaces.

**Step 7: Publish and re-test**
- Publish, then run pagespeed.web.dev on mobile 2 or 3 times; scores vary by about 5 points between runs.
- If the score is still under 90, check the test report's list of fixes for the largest remaining item and handle that next.

## Expected result

```text
Now (live):                         59
+ quick fixes already made          ~70
+ Steps 1-3                         ~85-90
+ Steps 4-6                         90-95
```

Ads can still cost a few points on some runs, because Google's test counts ad scripts even when they load late.

## Technical details
- `src/App.tsx`: drop `SplashLoader`, or show it only before the first render.
- `src/lib/routePrefetch.ts`: remove the `prefetchAllRoutesWhenIdle` call in `App.tsx` and keep `installLinkPrefetch` for hover and viewport links. Exclude `/admin` routes from prefetching.
- `vite.config.ts`: add `build.rollupOptions.output.manualChunks` (react-vendor, supabase, tiptap, recharts). Make sure admin pages are only reachable through lazy imports.
- `src/assets/dominica_logo.png`: replace it with a WebP of about 400 px width, and set `width`/`height` on the `<img>` tags.
- Hero image: build URLs with `/api/storage-render/...?width=&quality=70&format=webp` plus `srcset`/`sizes`, and match the `<link rel=preload>` in `Index.tsx` to the same `imagesrcset`.
- CLS: add `min-h` to `DominicaInfoStrip`, the breaking ticker and the ad slot containers.
