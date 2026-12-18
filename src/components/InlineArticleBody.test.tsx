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
});
