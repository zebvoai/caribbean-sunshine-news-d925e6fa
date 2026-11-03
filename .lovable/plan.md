# DM News: full SEO and performance audit

I tested the live site (www.dominicanews.dm) directly: every sitemap link, every internal link, 22 page types loaded in a browser, what Google and Facebook bots receive, redirects, and the site's code. Google's PageSpeed test hit its daily limit again, so the speed figures below come from my own measurements plus your score of 65.

The live site has none of the speed fixes yet. The preview already has some of them (loading screen removed, fonts, delayed ads, smaller logo, lazy images, smaller first download), but they haven't been published. They are marked "done in preview" below.

## What's already good
- HTTPS, and both `dominicanews.dm` and `http://` redirect to `www` permanently.
- All 94 sitemap links work (no broken links), and there are no broken internal links.
- Page titles are unique per page, and each page has one canonical tag pointing to itself.
- robots.txt is correct and blocks `/admin`. RSS, news sitemap, ads.txt and llms.txt all load.
- Social-media bots get a correct article title and photo.
- Each page has a single H1, except category pages and the error page (see below).
- Every image has alt text, and Accessibility, Best Practices and SEO all score well.

## Issues found, by impact

### Critical (fix first)
| # | Issue | Where | How to fix |
|---|---|---|---|
| 1 | **The sitemap lists only 50 of 426 published articles,** so Google can't easily find 376 stories. | `supabase/functions/sitemap/index.ts`: asks for articles with no limit, so it gets the default of 50 | Ask for every published article (in pages of 1,000). Add `lastmod` from each article's last update. Split into a sitemap index once there are more than 1,000 URLs. |
| 2 | **The Carnival, WCMF and Miss Dominica pages show "Page Not Found"** but are listed in the sitemap. | `src/App.tsx`: links like `/dominica-carnival-:year` aren't supported by the page router | Use one `/:eventSlug` page that reads the event and year from the link, or list each year's link separately. Then re-check the sitemap. |
| 3 | **Every page has two meta descriptions, two og:titles and two og:urls.** The first is always the homepage version, so Google and social sites may show the homepage summary for articles. | `index.html` sitewide tags, plus the per-page tags added on top of them | Remove the sitewide description, og:title, og:description and og:url from `index.html` and let each page set its own. Keep a fallback only in the bot preview function. |
| 4 | **Missing pages return "200 OK" instead of "404 Not Found"** and are marked as indexable (a "soft 404"). | `vercel.json` catch-all rewrite, `NotFound.tsx` | Add `noindex` to the error page now. Use the bot preview function to return a real 404 for unknown article links and unknown pages. |
| 5 | **Speed: mobile score 65** (see the performance section below). | Site-wide | Steps P1 to P8. |

### High
| # | Issue | Where | How to fix |
|---|---|---|---|
| 6 | **Category pages have no H1 heading.** | `src/pages/Index.tsx`: the H1 only shows on the homepage | Show "Dominica Politics News" (and the same for other categories) as the H1 on category pages, using the existing intro text. |
| 7 | **The top menu links to old `/?cat=politics` addresses,** which redirect first. That's 13 redirect links on every page, and the redirect keeps `?cat=` in the address. | `src/components/NavBar.tsx:115`, `vercel.json` | Link straight to `/category/{slug}`. Make the redirect drop `?cat=`. |
| 8 | **The homepage description is 161 characters and has an em dash,** which you asked to avoid. | `index.html` | Rewrite it to 140 to 155 characters with no em dash. Also remove the em dash from page titles such as authors, elections and people (around 8 templates). |
| 9 | **The share image is 918 KB.** WhatsApp shows no preview for images that large. | `public/og-image.png` | Re-save it at 1200x630 as a JPG under 250 KB. |
| 10 | **The backup Lovable address (lovable.app) is an indexable copy** of the whole site (duplicate content). | Hosting settings | Redirect it to www, or add a `noindex` header there. |
| 11 | **Search result pages (`/search?q=`) are indexable.** | `SearchPage.tsx` | Add `noindex, follow`. |
| 12 | **The homepage sends Google an almost empty page** (5 KB) until the app loads. Articles are fine because bots get a prepared version. | `og-proxy` and `vercel.json` | Send bots a prepared homepage and category pages too, with headlines and links, the same way article pages already work. Longer term: [server rendering](https://lovable.dev/blog/building-apps-using-tanstack-start). |

### Medium
| # | Issue | Where | How to fix |
|---|---|---|---|
| 13 | **Every article carries a generic FAQ block,** which can be seen as duplicate content across hundreds of articles. | `ArticleFAQ.tsx` in `ArticlePage.tsx` | Show it only on category pages, or drop its FAQ schema from articles. |
| 14 | **Images have no width and height set** (all 22 on the feed, all 12 on an article page), so the page jumps while loading. | `FeedPage.tsx`, `ArticlePage.tsx`, the logo in the header and footer | Add `width` and `height` (or a fixed aspect ratio) to every image. |
| 15 | **Five homepage images have empty alt text.** | `Index.tsx` (small images in some lists) | Give them a real description unless they are purely decorative. |
| 16 | **Tag pages aren't in the sitemap,** and their titles are lowercase ("independence"). | `sitemap/index.ts`, `TagPage.tsx` | Add tags that have 3 or more articles, and capitalise their titles. |
| 17 | **The news sitemap has only 3 stories,** because it only covers the last 48 hours. | Publishing rhythm | Not a code issue: publish daily so Google News keeps finding stories. |
| 18 | **The sitemap is slow** (2.6 seconds). | `sitemap` function | Cache it for 15 minutes on the server. |
| 19 | **About and tag pages have no H2 sections,** and About is very thin. | Page content | Add sections such as "Our team" and "How we report", plus a contact block. |
| 20 | **Language tags (hreflang) point every page to the homepage.** | `index.html` | Remove them from `index.html`; each page should point to its own address, or skip them since the site has one language. |

### Low
- **Apple icon:** uses an SVG; use a 180px PNG instead.
- **Search Console:** isn't linked to this project here, even though it's set up in Google. Link it so indexing can be checked automatically.
- **Prefetch hints:** remove the ones for sites that aren't used early.

## Performance (mobile score 65 to 90+)
| Step | Problem | Fix | Expected gain | Status |
|---|---|---|---|---|
| P1 | A 2-second loading screen covers the site on every first visit | Remove it | +15 to 25 | done in preview |
| P2 | Fonts load in a chain, and too many weights load | Load fonts directly, use fewer weights | +5 | done in preview |
| P3 | AdSense and Analytics load at the start | Start them on first scroll or tap, or after 3 seconds | +5 to 10 | done in preview |
| P4 | The 232 KB logo | Replace with a 15 KB version | +2 | done in preview |
| P5 | Every page and all admin code downloads in the background | Load ahead only on hover or scroll, split out the admin code | +5 to 8 | done in preview |
| P6 | Card images all load straight away | Lazy-load images below the first screen | +3 | done in preview |
| P7 | The main story image isn't sized for phones | Phone-sized WebP versions, with the matching preload | +4 to 6 | to do |
| P8 | Content jumps while loading | Fixed sizes for images, the info strip, the breaking-news bar and ad spaces (issue 14) | keeps the jumping score under 0.1 | to do |

Targets: main image shown in under 2.5 seconds, jumping score under 0.1, tap response under 200ms, score 90+.

## Implementation checklist (in order)
1. Publish the speed fixes already in the preview (P1 to P6), then re-run PageSpeed.
2. Sitemap: list all 426+ articles with `lastmod`, plus tags; cache it (issues 1, 16, 18).
3. Fix the event landing pages (2).
4. Remove the duplicate sitewide meta and hreflang tags from `index.html` (3, 20).
5. Add `noindex` to the error and search pages; return real 404s to bots (4, 11).
6. Add the category H1; point the menu straight at category links (6, 7).
7. Rewrite the homepage description and remove em dashes from titles (8).
8. Compress the share image; add the Apple icon (9, Low).
9. Image sizes, alt text and phone-sized hero image (14, 15, P7, P8).
10. Limit the FAQ block to category pages (13).
11. Send bots a prepared homepage and category pages (12).
12. Redirect or noindex the lovable.app copy (10). This is a hosting setting I'll guide you through.
13. Publish, resubmit the sitemap in Google Search Console and Bing, and re-run PageSpeed.

## Expected outcome
Google can find all of your articles (up from 50), there are no broken landing pages or soft 404s, every page has its own description, and mobile speed reaches 90+.
