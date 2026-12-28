import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSeoGenerator } from "./useSeoGenerator";
import { AI_SESSION_KEY, generateArticleSeo } from "@/lib/seoGenerator";
vi.mock("@/lib/seoGenerator", async (original) => ({ ...await original<typeof import("@/lib/seoGenerator")>(), generateArticleSeo: vi.fn() }));
const input = { title: "Road repairs", excerpt: "", body: "<p>Repairs begin Monday.</p>" };
const output = { choices: ["Roseau road repairs begin on Monday"] };
afterEach(() => { cleanup(); sessionStorage.clear(); vi.resetAllMocks(); });
describe("one-click SEO generation", () => {
  it("allows headline and description requests concurrently but blocks duplicates per field", async () => {
    sessionStorage.setItem(AI_SESSION_KEY, "verified-session");
    let finish: (value: typeof output) => void;
    vi.mocked(generateArticleSeo).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { result } = renderHook(() => useSeoGenerator());
    const title = result.current.generate({ ...input, field: "title" });
    await expect(result.current.generate({ ...input, field: "title" })).rejects.toThrow("this field");
    vi.mocked(generateArticleSeo).mockResolvedValueOnce(output);
    await expect(result.current.generate({ ...input, field: "description" })).resolves.toEqual(output);
    finish!(output);
    await expect(title).resolves.toEqual(output);
    expect(generateArticleSeo).toHaveBeenCalledTimes(2);
  });
  it("generates directly with no access dialog or sign-in step", async () => {
    vi.mocked(generateArticleSeo).mockResolvedValue(output);
    const { result } = renderHook(() => useSeoGenerator());
    await act(async () => { expect(await result.current.generate(input)).toEqual(output); });
    expect(generateArticleSeo).toHaveBeenCalledWith(input);
    expect(result.current).not.toHaveProperty("accessDialog");
  });
});
