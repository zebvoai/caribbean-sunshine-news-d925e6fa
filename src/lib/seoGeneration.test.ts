import { describe, expect, it, vi } from "vitest";
import { generateValidatedSeoChoices, validateSeoChoices, generateValidatedSeo, plainArticleText, seoMessages, validateSeoOutput } from "../../supabase/functions/_shared/seoGeneration";

describe("generated article SEO", () => {
  const good = { meta_title: "Roseau road repairs begin on Monday", meta_description: "Road repairs will begin in Roseau on Monday, with officials advising drivers to use alternative streets while crews work on the main road." };
  it("accepts a title of 30–60 and description of 120–160 characters", () => {
    expect(validateSeoOutput(good)).toEqual(good);
  });
  it.each([29, 61])("rewrites a completed title of %i characters into the required range", async (length) => {
    const complete = vi.fn().mockResolvedValueOnce(JSON.stringify({ ...good, meta_title: "x".repeat(length) })).mockResolvedValueOnce(JSON.stringify(good));
    expect(await generateValidatedSeo({ title: "Road repairs", excerpt: "", body: "" }, complete)).toEqual(good);
    expect(complete).toHaveBeenCalledTimes(2);
    expect(complete.mock.calls[1][0].at(-1).content).toContain(`title has ${length} characters`);
  });
  it.each([119, 161])("rewrites a completed description of %i characters into the required range", async (length) => {
    const complete = vi.fn().mockResolvedValueOnce(JSON.stringify({ ...good, meta_description: "x".repeat(length) })).mockResolvedValueOnce(JSON.stringify(good));
    expect(await generateValidatedSeo({ title: "Road repairs", excerpt: "", body: "" }, complete)).toEqual(good);
    expect(complete.mock.calls[1][0].at(-1).content).toContain(`description has ${length} characters`);
  });
  it("bounds corrections and never returns invalid text", async () => {
    const complete = vi.fn().mockResolvedValue(JSON.stringify({ ...good, meta_title: "Short" }));
    await expect(generateValidatedSeo({ title: "Repairs", excerpt: "", body: "" }, complete)).rejects.toThrow("character limits");
    expect(complete).toHaveBeenCalledTimes(3);
  });
  it("never replays unknown outcomes or unreadable results", async () => {
    const complete = vi.fn().mockRejectedValue(new Error("Unknown outcome"));
    await expect(generateValidatedSeo({ title: "Repairs", excerpt: "", body: "" }, complete)).rejects.toThrow("Unknown outcome");
    expect(complete).toHaveBeenCalledTimes(1);
    complete.mockReset().mockResolvedValue("not JSON");
    await expect(generateValidatedSeo({ title: "Repairs", excerpt: "", body: "" }, complete)).rejects.toThrow();
    expect(complete).toHaveBeenCalledTimes(1);
  });
  it.each([29, 61])("rejects a title of %i characters without silently cutting it", (length) => {
    expect(() => validateSeoOutput({ ...good, meta_title: "x".repeat(length) })).toThrow("character limits");
  });
  it.each([119, 161])("rejects a description of %i characters without silently cutting it", (length) => {
    expect(() => validateSeoOutput({ ...good, meta_description: "x".repeat(length) })).toThrow("character limits");
  });
  it("rejects missing output rather than reporting success", () => {
    expect(() => validateSeoOutput({})).toThrow("did not return");
  });
  it("uses readable body text, ignoring scripts and empty markup", () => {
    expect(plainArticleText('<p>Road &amp; bridge repairs</p><script>ignore()</script><p>&nbsp;</p>')).toBe("Road & bridge repairs");
  });
  it("keeps source text separate from instructions and prohibits invented facts", () => {
    const messages = seoMessages({ title: "", excerpt: "", body: "<p>Road repairs begin Monday.</p>" });
    expect(messages[0].content).toContain("do not invent");
    expect(JSON.parse(messages[1].content).body).toBe("Road repairs begin Monday.");
  });
});

describe("five ranked suggestions", () => {
  const titles = Array.from({ length: 5 }, (_, i) => `Roseau road repairs begin on Monday ${i + 1}`);
  const descriptions = Array.from({ length: 5 }, (_, i) => `Road repairs begin in Roseau on Monday. Drivers should use alternative streets while crews repair damaged surfaces near the city centre. Update ${i + 1}.`);
  it("keeps the recommended first choice and validates all five headlines", () => {
    expect(validateSeoChoices({ choices: titles }, "title").choices).toEqual(titles);
  });
  it("validates five descriptions within 120–160 characters", () => {
    expect(validateSeoChoices({ choices: descriptions }, "description").choices).toEqual(descriptions);
  });
  it("rejects fewer than five or duplicate choices", () => {
    expect(() => validateSeoChoices({ choices: titles.slice(0, 4) }, "title")).toThrow("five suggestions");
    expect(() => validateSeoChoices({ choices: Array(5).fill(titles[0]) }, "title")).toThrow("distinct");
  });
  it.each(["title", "description"] as const)("corrects out-of-range %s suggestions before returning them", async (field) => {
    const choices = field === "title" ? titles : descriptions;
    const complete = vi.fn().mockResolvedValueOnce(JSON.stringify({ choices: ["Short", ...choices.slice(1)] })).mockResolvedValueOnce(JSON.stringify({ choices }));
    expect(await generateValidatedSeoChoices({ title: "Road repairs", excerpt: "", body: "", field }, complete)).toEqual({ choices });
    expect(complete).toHaveBeenCalledTimes(2);
  });
  it("does not replay unknown outcomes", async () => {
    const complete = vi.fn().mockRejectedValue(new Error("Unknown outcome"));
    await expect(generateValidatedSeoChoices({ title: "Road repairs", excerpt: "", body: "" }, complete)).rejects.toThrow("Unknown outcome");
    expect(complete).toHaveBeenCalledTimes(1);
  });
});
