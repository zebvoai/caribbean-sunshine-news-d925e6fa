import { getLivePhotos } from "../../supabase/functions/_shared/livePhotos";
import { Pin, Share2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import type { LiveBlogEntry } from "@/lib/mongoApi";
import { splitLiveEntry } from "@/lib/liveEntry";
import { getOptimizedImageUrl, getProxiedAssetUrl, responsiveImageSrcSet, retryImageFallback } from "@/lib/networkProxy";
import InlineArticleBody from "@/components/InlineArticleBody";

interface Props {
  entry: LiveBlogEntry;
  onShare: (entry: LiveBlogEntry) => void;
}

const LABELS = {
  breaking: { text: "Breaking", className: "bg-destructive text-destructive-foreground border-destructive" },
  developing: { text: "Developing", className: "bg-transparent text-destructive border-destructive" },
} as const;

/** One update in the live timeline: optional badge, headline, text, photo with caption, and a share button. */
const LiveEntryCard = ({ entry, onShare }: Props) => {
  const { title, body } = splitLiveEntry(entry);
  const photos = getLivePhotos(entry);
  const label = entry.label ? LABELS[entry.label] : null;

  return (
    <article className="relative rounded-xl border border-border bg-card px-5 py-5 sm:px-6 sm:py-6 shadow-[var(--card-shadow)]">
      {(label || entry.is_pinned) && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {label && (
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${label.className}`}>
              {label.text}
            </span>
          )}
          {entry.is_pinned && (
            <span className="inline-flex items-center gap-1 rounded-full border border-primary px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary">
              <Pin className="h-3 w-3" aria-hidden="true" /> Pinned
            </span>
          )}
        </div>
      )}

      {title && (
        <h3 className="mb-3 font-heading text-xl sm:text-2xl font-bold leading-snug text-foreground">{title}</h3>
      )}

      {body.trim() && (
        <InlineArticleBody
          html={body}
          linkEntities={false}
          showToc={false}
          className="prose max-w-none font-body text-foreground prose-p:leading-relaxed
            prose-headings:font-heading prose-headings:text-foreground
            prose-a:text-primary prose-a:underline prose-img:rounded-lg prose-img:mx-auto
            prose-blockquote:border-primary prose-blockquote:text-muted-foreground
            prose-li:marker:text-destructive"
        />
      )}

      <div className={photos.length > 1 ? "mt-4 grid grid-cols-2 gap-3" : "mt-4"}>
      {photos.map((photo, index) => (
        <figure key={`${photo.url}-${index}`} className="min-w-0">
          <Dialog>
            <DialogTrigger asChild>
              <button type="button" aria-label={photos.length > 1 ? `Open photo preview ${index + 1}` : "Open photo preview"} className="mx-auto block max-w-full rounded-lg cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          <img
            src={getOptimizedImageUrl(photo.url, { width: 900, format: "webp", quality: 78, resize: "contain" })}
            srcSet={responsiveImageSrcSet(photo.url, [320, 640, 900], { format: "webp", quality: 78, resize: "contain" })}
            sizes="(max-width: 640px) 50vw, 640px"
            alt={photo.alt || ""}
            loading="lazy"
            decoding="async"
            className="mx-auto block h-auto max-h-[280px] sm:max-h-[320px] w-auto max-w-full rounded-lg object-contain"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.originalTried) {
                img.dataset.originalTried = "true";
                img.removeAttribute("srcset");
                img.removeAttribute("sizes");
                img.src = getProxiedAssetUrl(photo.url);
                return;
              }
              if (!retryImageFallback(img)) img.style.display = "none";
            }}
          />
              </button>
            </DialogTrigger>
            <DialogContent className="w-[94vw] max-w-5xl max-h-[94dvh] gap-2 rounded-lg p-4 pt-10">
              <DialogTitle className="sr-only">Photo preview</DialogTitle>
              <DialogDescription className="sr-only">Full photo from this live update.</DialogDescription>
              <img
                src={getOptimizedImageUrl(photo.url, { width: 1600, format: "webp", quality: 85, resize: "contain" })}
                srcSet={responsiveImageSrcSet(photo.url, [640, 1200, 1600], { format: "webp", quality: 85, resize: "contain" })}
                sizes="(max-width: 1024px) 94vw, 1024px"
                alt={photo.alt || "Live update photo"}
                className="mx-auto block h-auto max-h-[75dvh] w-auto max-w-full object-contain"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.dataset.originalTried) {
                    img.dataset.originalTried = "true";
                    img.removeAttribute("srcset");
                    img.removeAttribute("sizes");
                    img.src = getProxiedAssetUrl(photo.url);
                    return;
                  }
                  retryImageFallback(img);
                }}
              />
              {photo.caption && <p className="max-h-[10dvh] overflow-y-auto text-center text-sm text-muted-foreground">{photo.caption}</p>}
            </DialogContent>
          </Dialog>
          {photo.caption && (
            <figcaption className="mt-2 text-sm leading-snug text-muted-foreground">{photo.caption}</figcaption>
          )}
        </figure>
      ))}
      </div>

      {entry.author_name && (
        <p className="mt-4 text-xs font-medium text-muted-foreground">Posted by {entry.author_name}</p>
      )}

      <button
        type="button"
        onClick={() => onShare(entry)}
        aria-label={title ? `Share update: ${title}` : "Share this update"}
        className="absolute -bottom-4 right-5 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Share2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </article>
  );
};

export default LiveEntryCard;
