import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, Outlet } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ScrollToTop from "./ScrollToTop";

// The test browser's AbortSignal is not the one Node's Request accepts, which makes
// router.navigate throw before ScrollToTop runs; drop the signal for these tests.
const NodeRequest = globalThis.Request;
globalThis.Request = class extends NodeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(input, init ? { ...init, signal: undefined } : init);
  }
} as typeof Request;

let scrollY = 0;
const scrollTo = vi.fn((opts: ScrollToOptions) => {
  scrollY = opts.top ?? 0;
});

const flushFrames = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
};

const userScrollsTo = async (y: number) => {
  scrollY = y;
  window.dispatchEvent(new Event("scroll"));
  await flushFrames();
};

beforeEach(() => {
  scrollY = 0;
  sessionStorage.clear();
  scrollTo.mockClear();
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => scrollY });
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
});

afterEach(() => vi.restoreAllMocks());

const makeRouter = () =>
  createMemoryRouter(
    [
      {
        element: (
          <>
            <ScrollToTop />
            <Outlet />
          </>
        ),
        children: [
          { path: "/", element: <div>home</div> },
          { path: "/news/:slug", element: <div>article</div> },
        ],
      },
    ],
    { initialEntries: ["/"] },
  );

describe("ScrollToTop", () => {
  it("opens a new article at the top", async () => {
    const router = makeRouter();
    render(<RouterProvider router={router} />);
    await userScrollsTo(1800);
    await act(() => router.navigate("/news/story"));
    expect(scrollY).toBe(0);
  });

  it("returns to the saved feed position when going back", async () => {
    const router = makeRouter();
    render(<RouterProvider router={router} />);
    await userScrollsTo(1800);
    await act(() => router.navigate("/news/story"));
    await userScrollsTo(600);
    await act(() => router.navigate(-1));
    await flushFrames();
    expect(router.state.location.pathname).toBe("/");
    expect(scrollY).toBe(1800);
  });
});
