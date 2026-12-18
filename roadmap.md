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
