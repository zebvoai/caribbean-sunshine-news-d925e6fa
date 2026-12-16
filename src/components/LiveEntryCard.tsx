import { Pin, Share2 } from "lucide-react";
import type { LiveBlogEntry } from "@/lib/mongoApi";
import { splitLiveEntry } from "@/lib/liveEntry";
import { getProxiedAssetUrl, retryImageFallback } from "@/lib/networkProxy";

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
        <div
          className="prose max-w-none font-body text-foreground prose-p:leading-relaxed
            prose-headings:font-heading prose-headings:text-foreground
            prose-a:text-primary prose-a:underline prose-img:rounded-lg prose-img:mx-auto
            prose-blockquote:border-primary prose-blockquote:text-muted-foreground
            prose-li:marker:text-destructive"
          dangerouslySetInnerHTML={{ __html: body }}
        />
      )}

      {entry.image_url && (
        <figure className="mt-4">
          <img
            src={getProxiedAssetUrl(entry.image_url)}
            alt={entry.image_alt || ""}
            loading="lazy"
            decoding="async"
            className="mx-auto block h-auto max-h-[85vh] w-auto max-w-full rounded-lg object-contain"
            referrerPolicy="no-referrer"
            onError={(e) => { if (!retryImageFallback(e.currentTarget)) e.currentTarget.style.display = "none"; }}
          />
          {entry.image_caption && (
            <figcaption className="mt-2 text-sm leading-snug text-muted-foreground">{entry.image_caption}</figcaption>
          )}
        </figure>
      )}

      {entry.author_name && (
        <p className="mt-4 text-xs text-muted-foreground">Reported by {entry.author_name}</p>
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
