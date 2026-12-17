import { useState } from "react";
import { ExternalLink, Play } from "lucide-react";

/** Keep YouTube's playback controls; give article readers a clear, full-width starting point. */
const YouTubeArticlePlayer = ({ videoId }: { videoId: string }) => {
  const [started, setStarted] = useState(false);
  return (
    <div className="not-prose overflow-hidden rounded-2xl border border-border bg-background shadow-sm" data-testid="youtube-article-player">
      <div className="relative aspect-video bg-black">
        {started ? (
          <iframe
            src={`https://www.youtube.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`}
            title="YouTube video player"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 h-full w-full border-0"
          />
        ) : (
          <button type="button" aria-label="Play YouTube video" onClick={() => setStarted(true)}
            className="group absolute inset-0 flex h-full w-full items-center justify-center focus-visible:outline focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-primary">
            <img src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
            <span className="absolute inset-0 bg-black/25 transition-colors group-hover:bg-black/40" />
            <span className="relative flex flex-col items-center gap-3">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform group-hover:scale-110"><Play className="ml-1 h-7 w-7" fill="currentColor" aria-hidden="true" /></span>
              <span className="rounded-full bg-black/70 px-4 py-1.5 font-body text-sm font-semibold text-white">Play video</span>
            </span>
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 font-body text-sm">
        <span className="font-semibold text-foreground">Video coverage</span>
        <a href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-primary hover:underline">
          Watch on YouTube <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
};

export default YouTubeArticlePlayer;