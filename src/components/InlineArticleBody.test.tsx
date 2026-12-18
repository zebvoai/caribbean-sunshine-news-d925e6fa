import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import InlineArticleBody from "./InlineArticleBody";

describe("article body links", () => {
  it("shows only the links the editor added, never automatic ones", () => {
    const { container } = render(
      <MemoryRouter>
        <InlineArticleBody html='<p>Thomson Fontaine of the United Workers Party spoke in Roseau after the general election. <a href="/news/final">Final results</a></p>' />
      </MemoryRouter>,
    );
    const links = Array.from(container.querySelectorAll("a"));
    expect(links.map((a) => a.textContent)).toEqual(["Final results"]);
  });

  it("shows an embed between the paragraphs where the editor placed it", () => {
    const code = btoa('<iframe src="https://www.facebook.com/plugins/post.php?href=x" title="fb"></iframe>');
    const { container } = render(
      <MemoryRouter>
        <InlineArticleBody html={`<p>First paragraph</p><div data-embed-platform="facebook" data-embed-url="" data-embed-code="${code}">📎 FACEBOOK embed: custom embed code</div><p>Last paragraph</p>`} />
      </MemoryRouter>,
    );
    const text = container.textContent || "";
    expect(text).not.toContain("📎");
    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();
    const [first, last] = Array.from(container.querySelectorAll("p")).filter((p) => /paragraph/.test(p.textContent || ""));
    expect(first.compareDocumentPosition(iframe!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(iframe!.compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
