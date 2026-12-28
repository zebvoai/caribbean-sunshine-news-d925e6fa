import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSeoGenerator } from "./useSeoGenerator";
import { AI_SESSION_KEY, generateArticleSeo, SeoGenerationError } from "@/lib/seoGenerator";
vi.mock("@/lib/seoGenerator", async (original) => ({ ...await original<typeof import("@/lib/seoGenerator")>(), generateArticleSeo: vi.fn() }));
const input = { title: "Road repairs", excerpt: "", body: "<p>Repairs begin Monday.</p>" };
const output = { meta_title: "Roseau road repairs begin on Monday", meta_description: "Road repairs will begin in Roseau on Monday, with officials advising drivers to use alternative streets while crews work on the main road." };
afterEach(() => { cleanup(); sessionStorage.clear(); vi.resetAllMocks(); });
describe("one-click SEO generation", () => {
  it("generates directly with the verified sign-in and no access dialog", async () => {
    sessionStorage.setItem(AI_SESSION_KEY, "verified-session");
    vi.mocked(generateArticleSeo).mockResolvedValue(output);
    const { result } = renderHook(() => useSeoGenerator());
    await act(async () => { expect(await result.current.generate(input)).toEqual(output); });
    expect(generateArticleSeo).toHaveBeenCalledWith(input, "verified-session");
    expect(result.current).not.toHaveProperty("accessDialog");
  });
  it("never substitutes the browser admin flag for a verified session", async () => {
    sessionStorage.setItem("admin_authenticated", "true");
    const { result } = renderHook(() => useSeoGenerator());
    await expect(result.current.generate(input)).rejects.toThrow("Sign out and back in once");
    expect(generateArticleSeo).not.toHaveBeenCalled();
  });
  it("reports expired access without opening a password dialog and allows another attempt", async () => {
    sessionStorage.setItem(AI_SESSION_KEY, "expired-session");
    vi.mocked(generateArticleSeo).mockRejectedValueOnce(new SeoGenerationError("Confirm admin access", "auth_required")).mockResolvedValueOnce(output);
    const { result } = renderHook(() => useSeoGenerator());
    await expect(result.current.generate(input)).rejects.toThrow("Your AI sign-in has expired");
    sessionStorage.setItem(AI_SESSION_KEY, "renewed-session");
    await expect(result.current.generate(input)).resolves.toEqual(output);
    expect(result.current).not.toHaveProperty("accessDialog");
  });
});
