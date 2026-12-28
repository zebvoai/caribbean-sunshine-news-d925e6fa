import { describe, expect, it } from "vitest";
import { clickedWordRange } from "./RichTextEditor";

describe("clicked-word backlinks", () => {
  it("selects only the clicked word rather than the whole paragraph", () => {
    const text = "Repairs in Roseau begin Monday";
    const range = clickedWordRange(text, 14);
    expect(text.slice(range.from, range.to)).toBe("Roseau");
  });
  it("does not link blank space", () => {
    expect(clickedWordRange("   ", 1)).toEqual({ from: 1, to: 1 });
  });
});