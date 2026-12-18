import { decodeEmbedCode, encodeEmbedCode } from "./embedCode";

describe("embed code storage", () => {
  it("keeps embed code with non-English characters intact", () => {
    const code = '<blockquote class="twitter-tweet">Félicitations — 🎉</blockquote>';
    expect(decodeEmbedCode(encodeEmbedCode(code))).toBe(code);
  });
  it("still reads embeds saved before", () => {
    expect(decodeEmbedCode(btoa('<iframe src="https://x.test"></iframe>'))).toBe('<iframe src="https://x.test"></iframe>');
  });
});
