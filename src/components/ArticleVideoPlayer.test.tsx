import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ArticleVideoPlayer from "./ArticleVideoPlayer";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("ArticleVideoPlayer controls", () => {
  it("starts playback when readers press play", () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    render(<ArticleVideoPlayer src="/clip.mp4" title="La Plaine video 1" />);
    fireEvent.click(screen.getByRole("button", { name: "Play La Plaine video 1" }));
    expect(play).toHaveBeenCalledOnce();
  });

  it("applies readers' speed and mute selections", () => {
    const { container } = render(<ArticleVideoPlayer src="/clip.mp4" />);
    const video = container.querySelector("video")!;
    fireEvent.change(screen.getByRole("combobox", { name: "Playback speed" }), { target: { value: "1.5" } });
    expect(video.playbackRate).toBe(1.5);
    fireEvent.click(screen.getByRole("button", { name: "Mute video" }));
    expect(video.muted).toBe(true);
  });

  it("seeks to the reader's selected position", () => {
    const { container } = render(<ArticleVideoPlayer src="/clip.mp4" />);
    const video = container.querySelector("video")!;
    Object.defineProperty(video, "duration", { value: 30 });
    fireEvent.loadedMetadata(video);
    fireEvent.change(screen.getByRole("slider", { name: "Seek video" }), { target: { value: "12" } });
    expect(video.currentTime).toBe(12);
  });
});