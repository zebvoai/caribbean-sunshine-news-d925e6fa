import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import YouTubeArticlePlayer from "./YouTubeArticlePlayer";
import SocialEmbedRenderer from "./SocialEmbedRenderer";

afterEach(cleanup);

describe("YouTube article playback", () => {
  it("loads the original video with fullscreen controls when play is pressed", () => {
    const { container } = render(<YouTubeArticlePlayer videoId="1V_oRu6zP7Q" />);
    expect(container.querySelector("iframe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Play YouTube video" }));
    const frame = screen.getByTitle("YouTube video player");
    expect(frame.getAttribute("src")).toBe("https://www.youtube.com/embed/1V_oRu6zP7Q?autoplay=1&playsinline=1&rel=0");
    expect(frame.hasAttribute("allowfullscreen")).toBe(true);
    expect(screen.getByRole("link", { name: "Watch on YouTube" }).getAttribute("href")).toBe("https://www.youtube.com/watch?v=1V_oRu6zP7Q");
  });

  it("uses the same player for a pasted YouTube iframe", () => {
    render(<SocialEmbedRenderer platform="youtube" embed_url={null} embed_code={'<iframe src="https://www.youtube.com/embed/1V_oRu6zP7Q"></iframe>'} />);
    fireEvent.click(screen.getByRole("button", { name: "Play YouTube video" }));
    expect(screen.getByTitle("YouTube video player").getAttribute("src")).toContain("/1V_oRu6zP7Q?");
  });
});