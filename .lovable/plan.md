# DM News: Speed and SEO improvement plan

The Google PageSpeed test couldn't run today because the daily limit for automated tests was used up. This plan is based on checking the live homepage (dominicanews.dm) directly and reading the site's code. Run pagespeed.web.dev once by hand to confirm the starting numbers. A mobile score of 65 usually means the main image appears slowly and the phone is busy running scripts.

## What's slowing the site down

```text
Issue                                         Affects               Priority  Expected gain
1. Nothing shows until the main app file      LCP, FCP, mobile      High      +10-15 pts
   (424 KB, 134 KB compressed) has downloaded
   and run
2. Fonts load in a chain, and 3 families      FCP, LCP, CLS         High      +5-8 pts
   with 15 weights load sitewide
3. Ads + Analytics start loading at once      TBT/INP, mobile       High      +5-10 pts
4. Homepage asks for up to 100 articles       LCP, TBT              High      +4-8 pts
   before showing anything
5. Images are not resized for the screen      LCP, total size       Medium    +3-6 pts
6. Cards and ads appear late and push         CLS                   Medium    keeps CLS < 0.1
   content around
7. Search engines see an empty page until     SEO, social previews  Medium    better indexing
   the app finishes loading
8. Too many early connections, some unused    small FCP gain        Low       +1-2 pts
```

LCP is how fast the main image or text appears, FCP is when anything first shows, TBT/INP is how long the page freezes on taps, and CLS is how much content jumps around.

## Step by step

**Step 1: Show the homepage sooner (High)**
- Split the main app file so the homepage only downloads what it needs. The admin area, text editor, charts and other pages load separately.
- Check which large add-ons are included and remove or delay them.
- Impact: the main file should drop from about 134 KB compressed to under 70 KB, and the first content should show 1-2 seconds sooner on phones.

**Step 2: Load fonts the fast way (High)**
- Fonts are currently pulled in from inside the site's style file, which adds a delay. Load them straight from the page instead, or host them on our own domain.
- Keep only the weights actually used (for example Playfair 700/800 and Source Sans 400/600). Drop IBM Plex Serif if it isn't used.
- Preload the one headline font and keep text showing while fonts load.
- Impact: noticeably faster first text, and less flicker.

**Step 3: Delay Ads and Analytics (High)**
- Start AdSense after the page has loaded and the reader starts interacting, or after about 3 seconds. Start Analytics after the page has loaded.
- Reserve fixed-size spaces for ad slots so nothing jumps.
- Impact: biggest gain for taps feeling responsive on mobile. AdSense alone is often worth 5-10 points.

**Step 4: Make the homepage's first request smaller (High)**
- Fetch only what the first screen needs (hero plus about 12 cards), and load more as the reader scrolls.
- Ask the server for only the fields cards need, not full article text.
- Cache the article list on the server for a short time (about 60 seconds).
- Impact: the first article list arrives faster, which speeds up LCP directly.

**Step 5: Right-size images (Medium)**
- Ask the image service for sizes that fit the screen (about 400, 800 and 1200 px wide) in WebP format, so phones get the smaller size.
- Load the hero image first. The current code also loads every card image straight away instead of only the ones on screen, so fix that.
- Impact: much smaller downloads on mobile and a faster hero image.

**Step 6: Stop content jumping (Medium)**
- Give every image, ad space, the weather and info strip, and the breaking-news bar a fixed height.
- Make the loading placeholders match the final card size.

**Step 7: Let search engines see real content (Medium, larger project)**
- Option A (smaller): build ready-made pages in advance for the homepage, category pages and articles.
- Option B (bigger): move the site to Lovable's newer template, which builds each page on the server ([what the upgrade gives you](https://lovable.dev/blog/building-apps-using-tanstack-start)).
- Impact: better indexing and Google News pickup, more reliable social previews, and faster first content.

**Step 8: Tidy up (Low)**
- Remove early connections to sites the homepage doesn't use on first load (Analytics, fonts if we host them ourselves).
- Use a proper PNG icon for Apple devices instead of the SVG.
- Make sure the site's code and images are cached long-term.

## Order

```text
Week 1: Steps 2, 3, 5, 8   (low risk, quick wins, about +15-20 pts)
Week 2: Steps 1, 4, 6      (code and data changes, about +10-15 pts)
Later:  Step 7             (bigger change)
Target: mobile 85-90+, LCP < 2.5s, CLS < 0.1, INP < 200ms
```

## Technical details
- `src/index.css` line 1 loads three Google Font families through a CSS `@import`. Move this to `<link>` tags in `index.html` or host the fonts ourselves.
- `NewsCard.tsx:57` uses `loading={priority ? "eager" : "eager"}`, so every card loads straight away. Use `"lazy"` when the card isn't the priority one.
- Split the code with `vite.config` `manualChunks` (react, router, supabase, tiptap, recharts). Check the build output with `rollup-plugin-visualizer`.
- Load `adsbygoogle.js` and `gtag` from a script injected after the `load` event or on idle.
- In `mongo-api`, add a field projection and `limit` for the homepage list, plus a `Cache-Control: s-maxage=60, stale-while-revalidate` header on the Vercel `/api` proxy.
- Build image URLs as `/api/storage-render/...?width=&quality=70&format=webp` with `srcset`/`sizes`.
