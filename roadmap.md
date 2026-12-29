# Google News sitemap
- [x] Include eligible published live coverage alongside recent articles, using stored publication timestamps.
- [x] Inspect existing sitemap lastmod sources; all existing values derive from stored page-specific dates, not generation time.
- [x] All 38 regression tests passed; deployed news sitemap and verified the unchanged public URL returns valid XML with the live election headline and original publication time.

# Google News tracker
- [x] Admin page showing where Google reports published live coverage appearing (dates only; verified with live data).

# Live entry authors
- [x] Let admins select one or more author profiles for each live timeline entry and show their byline publicly.
- [x] Verified the picker, deployed save handler and public byline with real author profiles; all 48 regression tests passed and temporary test coverage was removed.

# Facebook posting for live updates
- [x] Connect Zernio and find the Dominica News Facebook Page.
- [x] Post each new update on published live coverage to Facebook (headline, text, link, photos), without delaying the update.
- [ ] Confirm with the first real update that the post appears on the Facebook Page.

# Article links
- [x] Stop adding links to article text automatically; only links the editor adds are shown.
- [x] Show the editor's own links clearly in the admin article editor.
- [x] Show the full cover photo in the admin preview instead of a cropped strip.

# X auto-posting
- [x] Verify @Dominicanewsdm is connected in Zernio.
- [x] Add independent publish-once X sharing to article and live-entry publication paths.
- [x] Show X outcomes in Admin; 94 tests passed, browser status check passed, both publishing functions deployed.
- [ ] Confirm the first real X post after an actual publication (no unsolicited test posts).

# Article form layout
- [x] Move Cover Image below Article Body on create, edit and schedule forms.
- [x] Remove the separate Social Media Embeds panel while preserving stored embeds.
- [x] Verified all three forms in the preview, including the inline Embed dialog.

# CMS redesign
- [x] Shared page frame, headings and empty/loading states across all CMS screens.
- [x] New sidebar (New Article, live counts, View website, remembered collapse) and top bar with story search.
- [x] Dashboard rebuilt around what needs attention; Articles list with thumbnails, archive search, category filter and Load older stories.
- [x] Checked every screen on desktop and phone in the preview with real data (read-only).

# SEO auto-generation repair
- [x] Identify the rejected legacy AI provider and missing description function; prepare Lovable AI SDK and shared SEO validation.
- [x] Confirm access preference: reuse the existing CMS admin password; no separate AI password.
- [x] Store the same admin password server-side for AI verification.
- [x] Wire both article forms to one verified generator; deployed and exercised real title/description generation on New and Edit Article, same-password login and error preservation. All 115 tests pass; unauthenticated requests return 401.

# SEO suggestion choices
- [x] Generate five ranked, length-validated choices per field using verified CMS access.
- [x] Show selectable choices on New and Edit Article; allow both fields to generate simultaneously.
- [x] Verify selection, parallel generation, tests and deployed AI output.
- [x] Add phone/computer Google Search, Google News, Facebook and X mockups with arrow navigation.
- [x] Improve Create Live Blog layout and guidance without changing publishing behaviour.
- [x] Replace the Breaking News tab with controls in the Published article list.

# Article form cleanup
- [x] Combine cover preview and replacement controls; align author/category arrows.
- [x] Add confirmed Discard Changes to New and Edit Article; hide SEO H1 Override without clearing stored values.
- [x] Check both forms, cover replacement and discard without writing stories.
- [x] Add default-on Facebook/X choices and social scheduling with Dominica timezone to article forms and publication paths.
- [x] Verify independent social opt-outs and provider scheduling without posting live content.

# Latest CMS refinements
- [x] Remove the social provider name from visible sharing guidance.
- [x] Remove floating selection formatting while keeping the main toolbar.
- [x] Inspect the supplied recording and resolve its demonstrated issue.
- [x] Improve preview realism with correct platform typography, colours and desktop/phone sizing.

# Consistent article editing
- [x] Align Edit Article with New Article layout, sticky actions and shared form styling.
- [x] Keep existing editing, social choices, scheduling and stored values unchanged.
- [x] Verify desktop and phone editing, previews, discard and save payload without real writes.

# Long headline option
- [x] Add per-article password confirmation to New and Edit Article.
- [x] Preserve long headlines when saved/reopened while retaining short search titles.
- [x] Verify dialog success/error responses, article isolation and saved payload with mocked requests; deployed verification, real password response not exercised.

# Nearby links and preview placement
- [x] Add link-only floating controls to shared CMS editor; verified New/Edit and phone, read schedule/pages/live consumers.
- [x] Move previews below Publishing Options in both article forms; verified in the browser.
- [x] Show the Facebook caption in the mockup, matching the existing post content; verified without sending posts.

# Admin panel fixes (Dec 28)
- [x] Image Backup loads with the CMS sign-in, reads stories from where they are stored, and only re-checks while running.
- [x] Top-bar search no longer has duplicate entries errors.
- [x] Scheduling and backdating read times as Dominica time on every form; Schedule opens the New Article form.
- [x] Automatic publisher skips stories in the Recycle Bin.
- [x] Sign-in warns when AI features could not be switched on. Password check stays in the browser (owner's choice).


# WebP image delivery
- [x] Convert local JPEG story assets and serve stored JPEG/PNG images through WebP transformations with original-image fallbacks.
- [x] Verify image formats and rendering on the homepage, article, live and author pages: all site-managed responses were WebP, with no managed JPEG/PNG responses.

# Social sharing verification
- [x] Add Facebook/X account-response diagnostics, provider-free failure messages and the X retry endpoint/button; 161 tests and the mocked browser retry passed, and mongo-api/auto-publish are deployed.
- [ ] Confirm the next real Facebook/X retry against the connected accounts; no test post was sent.

# Later social sharing
- [x] Allow published articles to be shared on Facebook or X after being unselected at publication, including older stories.
- [x] Add duplicate-protected admin Share now actions and CMS-session renewal for manual sharing.
- [x] Verify opted-out/older sharing and both admin actions with regression tests.

# Git and publishing check
- [x] Checked local Git remotes and publish state; external Git sync status remains visible in Project Settings → Git, and publishing updates the live frontend from the latest saved commit.

# Render-blocking resource reduction
- [x] Defer non-critical toast JavaScript until browser idle and keep route-level code splitting.
- [x] Keep essential layout CSS before first paint; defer optional fonts and non-critical JavaScript instead.
- [x] Build and browser-check homepage/article rendering, deferred assets, and browser errors.

# Performance and missing-page requests
- [x] Resize oversized images through the existing WebP renderer and provide responsive sources for their displayed dimensions; browser-checked homepage and article.
- [x] Return a real 404 for unknown paths through the Vercel fallback function and show a custom page with site links; handler response tested, live Vercel response pending deployment.
- [x] Preserve public story, live and author images' natural proportions with contained or automatic-height rendering; browser-checked with no overflow.
- [x] Cache hashed CSS and JavaScript assets for one year with immutable headers in Vercel; live response headers pending deployment.

# Homepage layout stability
- [x] Remove the collapsing live placeholder, anchor navigation to the left, and reserve weather width.
- [x] Request live/breaking status concurrently and reveal the main region with its final top sections.
- [x] Production browser checks: desktop CLS 0.002 / LCP 0.82s, phone CLS 0 / LCP 0.60s; all 166 tests passed.
- [x] Published and browser-verified the Lovable website: desktop CLS 0.002 / LCP 1.41s, phone CLS 0 / LCP 0.61s.
- [ ] Custom-domain verification waits for its Vercel deployment to update; it still serves the previous CSS/JS version.

# Social preview image repair
- [x] Restore homepage/category image tags and keep a shared fallback for public pages without their own image.
- [x] Browser-checked twelve public page types and an article; confirmed the existing 1200×630 image returns HTTP 200 and crawler HTML includes image tags.
- [ ] Publish the repair and confirm the homepage image tags remain present on the live Lovable website.
