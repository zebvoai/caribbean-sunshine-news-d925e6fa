import { afterEach, describe, expect, it, vi } from "vitest";
import { AI_SESSION_KEY, generateArticleSeo, unlockSeoAi } from "./seoGenerator";
const output = { meta_title: "Roseau road repairs begin on Monday", meta_description: "Road repairs will begin in Roseau on Monday, with officials advising drivers to use alternative streets while crews work on the main road." };
const input = { title: "Road repairs", excerpt: "", body: "<p>Repairs begin Monday.</p>" };
afterEach(() => { vi.unstubAllGlobals(); sessionStorage.clear(); });
describe("article generation client", () => {
  it("uses the same endpoint for titles and descriptions", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(output)));
    vi.stubGlobal("fetch", fetcher);
    expect(await generateArticleSeo(input, "test-session")).toEqual(output);
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({ action: "generate", ...input });
  });
  it("does not report success for missing fields", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
    await expect(generateArticleSeo(input, "test-session")).rejects.toThrow("did not return");
  });
  it("preserves readable errors and never retries unknown AI outcomes", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "AI unavailable" }), { status: 502 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(generateArticleSeo(input, "test-session")).rejects.toThrow("AI unavailable");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("clears an expired AI session", async () => {
    sessionStorage.setItem(AI_SESSION_KEY, "test-session");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Confirm admin access", code: "auth_required" }), { status: 401 })));
    await expect(generateArticleSeo(input, "test-session")).rejects.toThrow("Confirm admin access");
    expect(sessionStorage.getItem(AI_SESSION_KEY)).toBeNull();
  });
  it("stores only the returned encrypted session, not the password", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ token: "test-session" }))));
    await unlockSeoAi("only-test-password");
    expect(sessionStorage.getItem(AI_SESSION_KEY)).toBe("test-session");
    expect(Object.values(sessionStorage)).not.toContain("only-test-password");
  });
});
