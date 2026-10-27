import { afterEach, describe, expect, it, vi } from "vitest";
import { facebookShareUrl, openShare } from "./share";

afterEach(() => vi.unstubAllGlobals());

describe("share navigation", () => {
  it("opens Facebook once without replacing the article tab", () => {
    const replace = vi.fn();
    const assign = vi.fn();
    const popup = { opener: {}, location: { replace } };
    const open = vi.fn(() => popup);
    vi.stubGlobal("window", { open, location: { assign } });
    const article = "https://www.dominicanews.dm/news/dominica-holds-48th-independence-parade-in-portsmouth";
    openShare(facebookShareUrl(article));
    expect(open).toHaveBeenCalledTimes(1);
    expect(popup.opener).toBeNull();
    expect(new URL(replace.mock.calls[0][0]).searchParams.get("u")).toBe(article);
    expect(assign).not.toHaveBeenCalled();
  });

  it("uses the same tab only when the popup is blocked", () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { open: vi.fn(() => null), location: { assign } });
    const url = facebookShareUrl("https://www.dominicanews.dm/news/example");
    openShare(url);
    expect(assign).toHaveBeenCalledExactlyOnceWith(url);
  });
});