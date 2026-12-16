import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LiveEntryCard from "./LiveEntryCard";
import type { LiveBlogEntry } from "@/lib/mongoApi";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("live update entries", () => {
  it("shows the selected author byline on the public timeline", () => {
    const entry: LiveBlogEntry = {
      id: "attributed-update", title: "Polling station report", content: "<p>Voters are arriving steadily.</p>",
      image_url: null, image_alt: null,
      author_name: "Marissa Laurent and Rhea Laurent", created_at: "2026-12-16T19:00:00Z", is_pinned: false,
    };
    render(<LiveEntryCard entry={entry} onShare={vi.fn()} />);

    expect(screen.getByText("Posted by Marissa Laurent and Rhea Laurent")).toBeTruthy();
  });
});

describe("live update videos", () => {
  it("uses the enhanced player for stored video HTML without losing text, poster or captions", () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    const entry: LiveBlogEntry = {
      id: "video-update", title: "Election day interview", content: '<p>Original reporting.</p><figure><video controls playsinline aria-label="PM Skerrit on Election Day" poster="/poster.jpg"><source src="/clip.mp4" type="video/mp4"></video><figcaption>Interview at the polling station.</figcaption></figure><p>Further reporting.</p>',
      image_url: null, image_alt: null, author_name: null, created_at: "2026-12-16T19:00:00Z", is_pinned: false,
    };
    const { container } = render(<LiveEntryCard entry={entry} onShare={vi.fn()} />);
    const video = container.querySelector("video")!;
    expect(video.getAttribute("src")).toBe("/clip.mp4");
    expect(video.getAttribute("poster")).toBe("/poster.jpg");
    expect(video.controls).toBe(false);
    expect(screen.getByText("Original reporting.")).toBeTruthy();
    expect(screen.getByText("Further reporting.")).toBeTruthy();
    expect(screen.getByText("Interview at the polling station.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Play PM Skerrit on Election Day" }));
    expect(play).toHaveBeenCalledOnce();
    fireEvent.change(screen.getByRole("combobox", { name: "Playback speed" }), { target: { value: "1.5" } });
    expect(video.playbackRate).toBe(1.5);
  });
});