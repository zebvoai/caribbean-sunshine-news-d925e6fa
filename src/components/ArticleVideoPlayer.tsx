import { useRef, useState } from "react";
import { Maximize, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";

interface ArticleVideoPlayerProps {
  src: string;
  poster?: string;
  title?: string;
  caption?: string;
  tracks?: { src: string; kind: string; srcLang: string; label: string }[];
}

const timeLabel = (value: number) => {
  const seconds = Number.isFinite(value) ? Math.floor(value) : 0;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

export default function ArticleVideoPlayer({ src, poster, title = "Article video", caption, tracks = [] }: ArticleVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState("");
  const [speed, setSpeed] = useState("1");

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) { video.pause(); return; }
    setError("");
    try { await video.play(); } catch { setError("Unable to play this video. Please try again."); }
  };

  const fullscreen = async () => {
    const video = videoRef.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (frameRef.current?.requestFullscreen) await frameRef.current.requestFullscreen();
      else video?.webkitEnterFullscreen?.();
    } catch { setError("Fullscreen is unavailable in this browser."); }
  };

  const buttonClass = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-background/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-background";

  return (
    <figure className="not-prose my-8 overflow-hidden rounded-2xl border border-border shadow-sm font-body">
      <div ref={frameRef} role="region" aria-label={title} className="bg-foreground text-background">
        <div className="relative flex items-center justify-center">
          <video ref={videoRef} src={src} poster={poster} playsInline preload="none" aria-label={title}
            className="block w-full max-h-[65vh] min-h-[220px] object-contain"
            onClick={togglePlay} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
            onDurationChange={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
            onError={() => setError("This video could not load. Try opening it directly below.")}
            onVolumeChange={(e) => setMuted(e.currentTarget.muted)}>
            {tracks.map((track) => <track key={track.src} {...track} />)}
          </video>
          {!playing && !error && <button type="button" aria-label={`Play ${title}`} onClick={togglePlay}
            className="absolute inline-flex h-20 w-20 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl ring-4 ring-background/30 transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-background">
            <Play className="ml-1 h-8 w-8" fill="currentColor" />
          </button>}
        </div>
        <div className="px-3 pb-2 pt-3 sm:px-4">
          <input aria-label="Seek video" type="range" min="0" max={duration || 1} step="0.01" value={time} disabled={!duration}
            onChange={(e) => { if (videoRef.current) { videoRef.current.currentTime = Number(e.target.value); setTime(Number(e.target.value)); } }}
            className="block h-5 w-full cursor-pointer accent-primary" />
          <div className="flex items-center gap-1">
            <button type="button" className={buttonClass} aria-label={playing ? "Pause video" : "Play video"} onClick={togglePlay}>{playing ? <Pause size={20} /> : <Play size={20} />}</button>
            <button type="button" className={buttonClass} aria-label="Replay video" onClick={() => { if (videoRef.current) { videoRef.current.currentTime = 0; setTime(0); } }}><RotateCcw size={18} /></button>
            <span className="mr-auto whitespace-nowrap text-xs tabular-nums">{timeLabel(time)} / {timeLabel(duration)}</span>
            <button type="button" className={buttonClass} aria-label={muted ? "Unmute video" : "Mute video"} onClick={() => { if (videoRef.current) videoRef.current.muted = !videoRef.current.muted; }}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
            <select aria-label="Playback speed" value={speed} onChange={(e) => { setSpeed(e.target.value); if (videoRef.current) videoRef.current.playbackRate = Number(e.target.value); }} className="h-11 w-16 rounded-lg bg-foreground text-background text-xs focus-visible:outline focus-visible:outline-background">
              {[0.5, 1, 1.5, 2].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
            </select>
            <button type="button" className={buttonClass} aria-label="Fullscreen video" onClick={fullscreen}><Maximize size={20} /></button>
          </div>
          {error && <p role="alert" className="px-2 pb-3 text-sm">{error} <a className="underline" href={src} target="_blank" rel="noopener noreferrer">Open video</a></p>}
        </div>
      </div>
      {caption && <figcaption className="bg-muted/40 px-4 py-3 text-sm text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}