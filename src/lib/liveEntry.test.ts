import { describe, expect, it } from "vitest";
import { parseLines, parseNames, splitLiveEntry } from "./liveEntry";

describe("live coverage form parsing", () => {
  it("turns one key point per line into a list, dropping bullets and blank lines", () => {
    expect(parseLines("- Roads closed\n\n2. PM speaks at 4 PM\n  • Shelters open  ")).toEqual([
      "Roads closed",
      "PM speaks at 4 PM",
      "Shelters open",
    ]);
  });

  it("keeps at most 8 key points", () => {
    expect(parseLines(Array.from({ length: 12 }, (_, i) => `Point ${i}`).join("\n"))).toHaveLength(8);
  });

  it("splits reporter names on commas, and, &", () => {
    expect(parseNames("Jane Doe, John Smith and Andy Brown & Sandra Lee")).toEqual([
      "Jane Doe",
      "John Smith",
      "Andy Brown",
      "Sandra Lee",
    ]);
  });

  it("uses the entry's own headline before any heading in the text", () => {
    expect(splitLiveEntry({ title: " Polls open ", content: "<h2>Old</h2><p>Text</p>" })).toEqual({
      title: "Polls open",
      body: "<h2>Old</h2><p>Text</p>",
    });
  });
});
