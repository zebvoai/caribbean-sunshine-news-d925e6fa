import { fireEvent, render, screen, waitFor, cleanup, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import AdminArticlesPage from "./AdminArticlesPage";
import { mongoApi } from "@/lib/mongoApi";

vi.mock("@/lib/mongoApi", () => ({ mongoApi: { getArticles: vi.fn(), getCategories: vi.fn(), updateArticle: vi.fn(), shareArticleOnFacebook: vi.fn(), shareArticleOnX: vi.fn() } }));
vi.mock("@/hooks/useAdminCounts", () => ({ ADMIN_COUNTS_KEY: ["admin-counts"], useAdminCounts: () => ({ data: { drafts: 0, scheduled: 0, live: 0 } }) }));
beforeEach(() => {
  sessionStorage.setItem("admin_authenticated", "true");
  sessionStorage.setItem("cms_ai_session", "test-token");
});
afterEach(() => { cleanup(); vi.resetAllMocks(); sessionStorage.clear(); });
describe("Published list breaking button", () => {
  it("toggles breaking status in place without a separate tab or changing publication status", async () => {
    let article = { id: "story-1", title: "Road repairs begin in Roseau", slug: "road-repairs", publication_status: "published", is_breaking: false };
    vi.mocked(mongoApi.getArticles).mockImplementation(async () => [article] as never);
    vi.mocked(mongoApi.getCategories).mockResolvedValue([]);
    vi.mocked(mongoApi.updateArticle).mockImplementation(async (_id, payload) => { article = { ...article, is_breaking: !!payload.is_breaking }; return article as never; });
    render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TooltipProvider><AdminArticlesPage /></TooltipProvider></QueryClientProvider></MemoryRouter>);
    const button = await screen.findByRole("button", { name: 'Breaking news for "Road repairs begin in Roseau"' });
    expect(screen.queryByRole("tab", { name: "Breaking News" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Published" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "true"));
    expect(mongoApi.updateArticle).toHaveBeenLastCalledWith("story-1", { is_breaking: true });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "false"));
    expect(mongoApi.updateArticle).toHaveBeenLastCalledWith("story-1", { is_breaking: false });
    expect(article.publication_status).toBe("published");
  });
});

describe("Published list X retry", () => {
  it("retries a failed X share in place", async () => {
    const article = { id: "story-1", title: "Road repairs begin in Roseau", slug: "road-repairs", publication_status: "published", twitter_post: { status: "failed", error: "Account unavailable", url: null } };
    vi.mocked(mongoApi.getArticles).mockResolvedValue([article] as never);
    vi.mocked(mongoApi.getCategories).mockResolvedValue([]);
    vi.mocked(mongoApi.shareArticleOnX).mockResolvedValue({ twitter_post: { status: "posted", url: "https://x.com/Dominicanewsdm/status/1", error: null } });
    render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TooltipProvider><AdminArticlesPage /></TooltipProvider></QueryClientProvider></MemoryRouter>);
    const status = await screen.findByTestId("article-x-status");
    fireEvent.click(within(status).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(mongoApi.shareArticleOnX).toHaveBeenCalledWith("story-1", "test-token"));
    await waitFor(() => expect(status).toHaveTextContent("Shared on X"));
  });
});


describe("Published list later social sharing", () => {
  it("offers Facebook and X sharing when both were unselected at publication", async () => {
    const article = {
      id: "story-1",
      title: "Road repairs begin in Roseau",
      slug: "road-repairs",
      publication_status: "published",
      social_plan: { facebook: false, twitter: false, scheduledFor: null },
    };
    vi.mocked(mongoApi.getArticles).mockResolvedValue([article] as never);
    vi.mocked(mongoApi.getCategories).mockResolvedValue([]);
    vi.mocked(mongoApi.shareArticleOnFacebook).mockResolvedValue({ facebook_post: { status: "posted", url: "https://facebook.com/1", error: null } });
    vi.mocked(mongoApi.shareArticleOnX).mockResolvedValue({ twitter_post: { status: "posted", url: "https://x.com/Dominicanewsdm/status/1", error: null } });
    render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TooltipProvider><AdminArticlesPage /></TooltipProvider></QueryClientProvider></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: 'Share "Road repairs begin in Roseau" on Facebook' }));
    await waitFor(() => expect(mongoApi.shareArticleOnFacebook).toHaveBeenCalledWith("story-1", "test-token"));
    expect(await screen.findByTestId("article-facebook-status")).toHaveTextContent("Shared on Facebook");

    fireEvent.click(screen.getByRole("button", { name: 'Share "Road repairs begin in Roseau" on X' }));
    await waitFor(() => expect(mongoApi.shareArticleOnX).toHaveBeenCalledWith("story-1", "test-token"));
    expect(await screen.findByTestId("article-x-status")).toHaveTextContent("Shared on X");
  });
});
