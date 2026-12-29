import { copyText, openShare, facebookShareUrl, twitterShareUrl } from "@/lib/share";
import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { mongoApi, MongoLiveUpdate, LiveBlogEntry } from "@/lib/mongoApi";
import { getOptimizedImageUrl, getProxiedAssetUrl, responsiveImageSrcSet, retryImageFallback } from "@/lib/networkProxy";
import SiteHeader from "@/components/SiteHeader";
import NavBar from "@/components/NavBar";
import SiteFooter from "@/components/SiteFooter";
import PageLoader from "@/components/PageLoader";
import { ChevronRight, Facebook, Twitter, Link2, RefreshCw } from "lucide-react";
import LiveEntryCard from "@/components/LiveEntryCard";
import { splitLiveEntry } from "@/lib/liveEntry";
import { buildSampleLiveUpdate, SAMPLE_LIVE_SLUG } from "@/lib/liveMock";
import { isPreviewHost } from "@/lib/previewHost";
import { useToast } from "@/hooks/use-toast";
import { buildSeoTitle } from "@/lib/seoTitle";

const POLL_INTERVAL = 30_000; // 30 seconds

const formatTime = (iso: string) =>
  `${new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Dominica" })} AST`;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/Dominica" });

const formatRelative = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return formatDate(iso);
};

const LiveUpdatePage = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [update, setUpdate] = useState<MongoLiveUpdate | null>(null);
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<LiveBlogEntry[]>([]);
  const [newEntriesCount, setNewEntriesCount] = useState(0);
  const lastEntryTimeRef = useRef<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Initial load
  useEffect(() => {
    if (!slug) return;
    const load = async () => {
      setLoading(true);
      try {
        const isSample = slug === SAMPLE_LIVE_SLUG && isPreviewHost(window.location.hostname);
        const data = isSample ? buildSampleLiveUpdate() : await mongoApi.getLiveUpdateBySlug(slug);
        setUpdate(data);
        const sorted = (data.entries || []).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        setEntries(sorted);
        if (sorted.length > 0) {
          lastEntryTimeRef.current = sorted[0].created_at;
        }
      } catch {
        navigate("/404", { replace: true });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [slug, navigate]);

  // Auto-polling for new entries
  useEffect(() => {
    if (!update?.is_live || !update?.id || update.id === "sample-live") return;

    const poll = async () => {
      try {
        const result = await mongoApi.pollLiveEntries(
          update.id,
          lastEntryTimeRef.current || undefined
        );
        if (result.entries.length > 0) {
          setEntries((prev) => {
            const existingIds = new Set(prev.map((e) => e.id));
            const newOnes = result.entries.filter((e) => !existingIds.has(e.id));
            if (newOnes.length === 0) return prev;
            const updated = [...newOnes, ...prev];
            lastEntryTimeRef.current = updated[0].created_at;
            setNewEntriesCount((c) => c + newOnes.length);
            return updated;
          });
        }
        // Update live status if it changed
        if (!result.is_live && update.is_live) {
          setUpdate((prev) => prev ? { ...prev, is_live: false, summary: result.summary } : prev);
        }
      } catch {
        // silent fail on poll
      }
    };

    pollRef.current = setInterval(poll, POLL_INTERVAL);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [update?.is_live, update?.id]);

  // Clear new count when user scrolls to top
  useEffect(() => {
    if (newEntriesCount > 0) {
      const timer = setTimeout(() => setNewEntriesCount(0), 5000);
      return () => clearTimeout(timer);
    }
  }, [newEntriesCount]);

  // Share
  const shareUrl = `https://www.dominicanews.dm/live/${slug}`;
  const shareFacebook = () => openShare(facebookShareUrl(shareUrl));
  const shareTwitter = () => openShare(twitterShareUrl(shareUrl, update?.title || ""));
  const shareEntry = async (entry: LiveBlogEntry) => {
    const url = `${shareUrl}#update-${entry.id}`;
    const title = splitLiveEntry(entry).title || update?.title || "Dominica News live update";
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === "AbortError") return;
      }
    }
    if (await copyText(url)) toast({ title: "Link copied", description: "Link to this update copied to clipboard" });
    else toast({ title: "Copy failed", variant: "destructive" });
  };

  // Open straight at a shared update (…#update-<id>)
  useEffect(() => {
    if (loading || !window.location.hash.startsWith("#update-")) return;
    const el = document.getElementById(window.location.hash.slice(1));
    if (el) requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
  }, [loading]);

  const [showAllPoints, setShowAllPoints] = useState(false);

  const copyLink = async () => {
    if (await copyText(shareUrl)) toast({ title: "Link copied", description: "Article link copied to clipboard" });
    else toast({ title: "Copy failed", variant: "destructive" });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <PageLoader />
        <SiteHeader />
        <NavBar />
        <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-muted rounded w-3/4" />
            <div className="h-4 bg-muted rounded w-1/2" />
            <div className="h-64 bg-muted rounded" />
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-4 bg-muted rounded" />
              ))}
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (!update) return null;

  const isSample = update.id === "sample-live";
  const coverSrc = update.cover_image_url
    ? getOptimizedImageUrl(update.cover_image_url, { width: 1200, height: 675, format: "webp", quality: 78, resize: "contain" })
    : null;
  const pinnedEntries = entries.filter((e) => e.is_pinned);
  const authors = update.authors?.length ? update.authors : ["Dominica News"];
  const keyPoints = update.key_points?.filter(Boolean) || [];
  const visiblePoints = showAllPoints ? keyPoints : keyPoints.slice(0, 2);
  const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  const pageTitle = buildSeoTitle(update.title);
  const pageDesc = (update.excerpt || `Live coverage: ${update.title}`).slice(0, 160);
  const canonical = `https://www.dominicanews.dm/live/${slug}`;
  const ogImage = update.cover_image_url || "https://www.dominicanews.dm/og-image.jpg";
  const liveLd = {
    "@context": "https://schema.org",
    "@type": "LiveBlogPosting",
    headline: update.title,
    description: pageDesc,
    url: canonical,
    coverageStartTime: update.published_at || undefined,
    coverageEndTime: !update.is_live ? update.updated_at || undefined : undefined,
    datePublished: update.published_at || undefined,
    dateModified: update.updated_at || undefined,
    image: ogImage ? [ogImage] : undefined,
    publisher: {
      "@type": "NewsMediaOrganization",
      name: "Dominica News",
      url: "https://www.dominicanews.dm",
      logo: { "@type": "ImageObject", url: "https://www.dominicanews.dm/favicon.svg" },
    },
    liveBlogUpdate: entries.slice(0, 20).map((e) => {
      const { title, body } = splitLiveEntry(e);
      const text = body.replace(/<[^>]+>/g, " ").trim();
      return {
        "@type": "BlogPosting",
        headline: (title || text).slice(0, 100),
        datePublished: e.created_at,
        articleBody: text,
      };
    }),
  };

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>{pageTitle}</title>
        <meta name="description" content={pageDesc} />
        <link rel="canonical" href={canonical} />
        {isSample && <meta name="robots" content="noindex, nofollow" />}
        <meta property="og:title" content={update.title} />
        <meta property="og:description" content={pageDesc} />
        <meta property="og:url" content={canonical} />
        <meta property="og:type" content="article" />
        <meta property="og:image" content={ogImage} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={update.title} />
        <meta name="twitter:description" content={pageDesc} />
        <meta name="twitter:image" content={ogImage} />
        {!isSample && <script type="application/ld+json">{JSON.stringify(liveLd)}</script>}
      </Helmet>
      <SiteHeader />
      <NavBar />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {isSample && (
          <p className="mb-6 rounded-lg border border-border bg-muted px-4 py-3 text-sm text-foreground">
            This is a sample page with made-up updates and photos. It is only visible in preview, not on the public site.
          </p>
        )}

        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-muted-foreground mb-6 font-body">
          <Link to="/" className="hover:text-foreground transition-colors">Home</Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <Link to="/live" className="hover:text-foreground transition-colors">Live</Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-foreground font-medium truncate max-w-[220px]">{update.title}</span>
        </nav>

        {/* Header: headline and byline beside the cover */}
        <header className={`grid gap-8 ${coverSrc ? "lg:grid-cols-2" : ""} lg:items-start`}>
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
              {update.is_live ? (
                <span className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-destructive">
                  <span className="relative flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-destructive">
                    <span className="h-1.5 w-1.5 rounded-full bg-destructive animate-pulse" />
                  </span>
                  Live updates
                </span>
              ) : (
                <span className="inline-flex items-center text-sm font-bold uppercase tracking-wide text-muted-foreground">
                  Live coverage · Ended
                </span>
              )}
              {update.is_live && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Auto-refreshing
                </span>
              )}
            </div>

            <h1 className="font-heading text-3xl sm:text-4xl lg:text-[2.6rem] font-bold leading-tight text-foreground">
              {update.title}
            </h1>

            <div className="mt-5 flex items-center gap-3">
              <div className="flex -space-x-2">
                {authors.map((name) => (
                  <span
                    key={name}
                    aria-hidden="true"
                    className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-background bg-primary text-xs font-bold text-primary-foreground"
                  >
                    {initials(name)}
                  </span>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">
                By <span className="font-semibold text-foreground">{authors.join(" and ")}</span>
              </p>
            </div>

            <p className="mt-3 text-sm text-muted-foreground">
              {update.published_at && <time dateTime={update.published_at}>{formatDate(update.published_at)}</time>}
              {update.updated_at && <> · Updated {formatRelative(update.updated_at)}</>}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm font-semibold text-foreground">Share</span>
              <button onClick={shareFacebook} className="flex h-9 w-9 items-center justify-center rounded-full bg-muted hover:bg-primary/10 transition-colors" aria-label="Share on Facebook" title="Share on Facebook">
                <Facebook className="h-4 w-4 text-foreground" />
              </button>
              <button onClick={shareTwitter} className="flex h-9 w-9 items-center justify-center rounded-full bg-muted hover:bg-primary/10 transition-colors" aria-label="Share on X" title="Share on X">
                <Twitter className="h-4 w-4 text-foreground" />
              </button>
              <button onClick={copyLink} className="flex h-9 w-9 items-center justify-center rounded-full bg-muted hover:bg-primary/10 transition-colors" aria-label="Copy link" title="Copy link">
                <Link2 className="h-4 w-4 text-foreground" />
              </button>
            </div>
          </div>

          {coverSrc && (
            <figure className="min-w-0">
              <img
                src={coverSrc}
                srcSet={responsiveImageSrcSet(update.cover_image_url, [480, 800, 1200], { format: "webp", quality: 78, resize: "contain" })}
                sizes="(max-width: 1024px) 100vw, 50vw"
                alt={update.cover_image_alt || update.title}
                width={1600}
                height={900}
                {...{ fetchpriority: "high" }}
                className="h-auto max-h-[560px] w-full rounded-xl bg-muted object-contain"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.dataset.originalTried) {
                    img.dataset.originalTried = "true";
                    img.removeAttribute("srcset");
                    img.removeAttribute("sizes");
                    img.src = getProxiedAssetUrl(update.cover_image_url);
                    return;
                  }
                  if (!retryImageFallback(img)) img.style.display = "none";
                }}
              />
              {update.cover_caption && (
                <figcaption className="mt-2 text-sm text-muted-foreground">{update.cover_caption}</figcaption>
              )}
            </figure>
          )}
        </header>

        <div className="mt-8 max-w-3xl">
          {/* Key points */}
          {keyPoints.length > 0 ? (
            <div className="border-b border-border pb-6">
              <ul className="space-y-2 pl-5 text-lg leading-relaxed text-foreground list-disc marker:text-destructive">
                {visiblePoints.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              {keyPoints.length > 2 && (
                <button
                  type="button"
                  onClick={() => setShowAllPoints((v) => !v)}
                  aria-expanded={showAllPoints}
                  className="mt-3 text-sm font-semibold text-foreground underline underline-offset-4 hover:text-primary"
                >
                  {showAllPoints ? "Show less" : "Read more"}
                </button>
              )}
            </div>
          ) : (
            update.excerpt && (
              <p className="border-b border-border pb-6 text-lg leading-relaxed text-foreground">{update.excerpt}</p>
            )
          )}

          {/* Summary / Recap — shown when coverage has ended */}
          {!update.is_live && update.summary && (
            <section className="mt-8 rounded-xl border border-border bg-card p-6">
              <h2 className="mb-4 font-heading text-xl font-bold text-foreground">Summary</h2>
              <div
                className="prose prose-lg max-w-none font-body text-foreground
                  prose-headings:font-heading prose-headings:text-foreground
                  prose-a:text-primary prose-a:underline
                  prose-img:rounded-lg prose-img:mx-auto
                  prose-blockquote:border-primary prose-blockquote:text-muted-foreground"
                dangerouslySetInnerHTML={{ __html: update.summary }}
              />
            </section>
          )}

          {/* New entries notification */}
          {newEntriesCount > 0 && (
            <div className="sticky top-2 z-10 mt-4 flex justify-center">
              <button
                onClick={() => { document.getElementById("live-timeline")?.scrollIntoView({ behavior: "smooth" }); setNewEntriesCount(0); }}
                className="bg-destructive text-destructive-foreground px-4 py-2 rounded-full text-sm font-bold shadow-lg animate-bounce"
              >
                {newEntriesCount} new update{newEntriesCount > 1 ? "s" : ""} ↑
              </button>
            </div>
          )}

          {entries.length > 0 ? (
            <section id="live-timeline" className="mt-6 scroll-mt-24" aria-label="Live updates">
              <h2 className="font-body text-sm font-normal text-muted-foreground">
                {entries.length} {entries.length === 1 ? "Update" : "Updates"}
              </h2>

              {/* Pinned updates stay on top */}
              {pinnedEntries.length > 0 && (
                <div className="mt-4 space-y-8">
                  {pinnedEntries.map((entry) => (
                    <LiveEntryCard key={`pinned-${entry.id}`} entry={entry} onShare={shareEntry} />
                  ))}
                </div>
              )}

              {/* Timeline */}
              <ol className="relative mt-4 before:absolute before:bottom-0 before:left-[12px] before:top-0 before:w-px before:bg-border">
                {entries.map((entry, i) => {
                  const day = formatDate(entry.created_at);
                  const newDay = i > 0 && day !== formatDate(entries[i - 1].created_at);
                  const old = Date.now() - new Date(entry.created_at).getTime() >= 24 * 60 * 60 * 1000;
                  return (
                    <li key={entry.id} id={`update-${entry.id}`} className="relative scroll-mt-24 pb-6">
                      {newDay && (
                        <div className="relative mb-2 flex items-center gap-3 bg-background py-2">
                          <div className="h-px flex-1 bg-border" />
                          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{day}</span>
                          <div className="h-px flex-1 bg-border" />
                        </div>
                      )}
                      <div className="relative flex items-center gap-2 py-3 pl-[4px]">
                        <span className="flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full border-2 border-destructive bg-background">
                          <span className="h-1.5 w-1.5 rounded-full bg-destructive" />
                        </span>
                        <time dateTime={entry.created_at} className="text-sm text-muted-foreground">
                          <span className="font-bold text-foreground">{old ? day : formatRelative(entry.created_at)}</span>{" "}
                          ({formatTime(entry.created_at)})
                        </time>
                      </div>
                      <LiveEntryCard entry={entry} onShare={shareEntry} />
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : (
            <div className="text-center py-16 text-muted-foreground">
              <p className="text-lg mb-2">No updates yet.</p>
              {update.is_live && (
                <p className="text-sm">Stay tuned. Updates will appear here automatically.</p>
              )}
            </div>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
};

export default LiveUpdatePage;
