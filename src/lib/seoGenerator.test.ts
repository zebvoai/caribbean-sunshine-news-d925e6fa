import { afterEach, describe, expect, it, vi } from "vitest";
import { AI_SESSION_KEY, generateArticleSeo, unlockSeoAi } from "./seoGenerator";
const output = { choices: Array.from({ length: 5 }, (_, i) => `Roseau road repairs begin on Monday ${i + 1}`) };
const input = { title: "Road repairs", excerpt: "", body: "<p>Repairs begin Monday.</p>" };
afterEach(() => { vi.unstubAllGlobals(); sessionStorage.clear(); });
describe("article generation client", () => {
  it("uses the same endpoint for titles and descriptions", async () => {
    sessionStorage.setItem(AI_SESSION_KEY, "test-session");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(output)));
    vi.stubGlobal("fetch", fetcher);
    expect(await generateArticleSeo(input)).toEqual(output);
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({ action: "generate", ...input });
  });
  it("does not report success for missing fields", async () => {
    sessionStorage.setItem(AI_SESSION_KEY, "test-session");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
    await expect(generateArticleSeo(input)).rejects.toThrow("five suggestions");
  });
  it("preserves readable errors and never retries unknown AI outcomes", async () => {
    sessionStorage.setItem(AI_SESSION_KEY, "test-session");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "AI unavailable" }), { status: 502 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(generateArticleSeo(input)).rejects.toThrow("AI unavailable");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("renews an expired session silently and generates on the same click", async () => {
    sessionStorage.setItem("admin_authenticated", "true");
    sessionStorage.setItem(AI_SESSION_KEY, "expired-session");
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "Confirm admin access", code: "auth_required" }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ token: "fresh-session" })))
      .mockResolvedValueOnce(new Response(JSON.stringify(output)));
    vi.stubGlobal("fetch", fetcher);
    expect(await generateArticleSeo(input)).toEqual(output);
    expect(fetcher.mock.calls[2][1].headers["x-cms-ai-token"]).toBe("fresh-session");
    expect(sessionStorage.getItem(AI_SESSION_KEY)).toBe("fresh-session");
  });
  it("gets a session automatically when none is stored, once for simultaneous requests", async () => {
    sessionStorage.setItem("admin_authenticated", "true");
    const fetcher = vi.fn((_url: string, init: RequestInit) => Promise.resolve(new Response(JSON.stringify(
      JSON.parse(init.body as string).action === "unlock" ? { token: "fresh-session" } : output))));
    vi.stubGlobal("fetch", fetcher);
    await Promise.all([generateArticleSeo(input), generateArticleSeo(input)]);
    expect(fetcher.mock.calls.filter(([, init]) => JSON.parse(init.body as string).action === "unlock")).toHaveLength(1);
  });
  it("does not renew for someone who is not signed in to the CMS", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await expect(generateArticleSeo(input)).rejects.toThrow("Please sign in to the CMS");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("renews only once, so a rejected renewal cannot loop", async () => {
    sessionStorage.setItem("admin_authenticated", "true");
    sessionStorage.setItem(AI_SESSION_KEY, "expired-session");
    const fetcher = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ error: "Confirm admin access", code: "auth_required" }), { status: 401 })));
    vi.stubGlobal("fetch", fetcher);
    await expect(generateArticleSeo(input)).rejects.toThrow("Confirm admin access");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("stores only the returned encrypted session, not the password", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ token: "test-session" }))));
    await unlockSeoAi("only-test-password");
    expect(sessionStorage.getItem(AI_SESSION_KEY)).toBe("test-session");
    expect(Object.values(sessionStorage)).not.toContain("only-test-password");
  });
});
