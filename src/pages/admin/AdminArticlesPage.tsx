import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { PenLine, Eye, Pencil, Trash2, FileText, ExternalLink, ImageOff, Loader2, Pin, Star, Zap } from "lucide-react";
import { toast } from "sonner";
import { SeoGenerationError, withCmsSession } from "@/lib/seoGenerator";
import { mongoApi, MongoArticle } from "@/lib/mongoApi";
import { cn } from "@/lib/utils";
import { formatAdminDate } from "@/lib/adminFormat";
import { ADMIN_COUNTS_KEY, useAdminCounts } from "@/hooks/useAdminCounts";
import { AdminBadge, AdminEmptyState, AdminListSkeleton, AdminPage, AdminPageHeader, AdminSearchInput } from "@/components/admin/AdminPage";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";


const STATUS_TABS = ["published", "draft", "scheduled"] as const;
type StatusTab = typeof STATUS_TABS[number];
const TAB_LABELS: Record<StatusTab, string> = { published: "Published", draft: "Drafts", scheduled: "Scheduled" };
const PAGE_SIZE = 50;

const RowAction = ({ label, children }: { label: string; children: React.ReactElement }) => (
  <Tooltip delayDuration={200} disableHoverableContent>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent className="font-body text-xs">{label}</TooltipContent>
  </Tooltip>
);

const ACTION_CLASS = "flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

const withSharingSession = <T,>(call: (token: string) => Promise<T>) => withCmsSession(async (token) => {
  try {
    return await call(token);
  } catch (error) {
    if ((error as { status?: number })?.status === 401) {
      throw new SeoGenerationError("Your CMS session is missing or expired. Please try again.", "auth_required");
    }
    throw error;
  }
});

const AdminArticlesPage = () => {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const statusParam = params.get("status") as StatusTab | null;
  const activeTab: StatusTab = statusParam && STATUS_TABS.includes(statusParam) ? statusParam : "published";
  const q = params.get("q") || "";
  const categoryId = params.get("category") || "";

  const [searchText, setSearchText] = useState(q);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [deleteTarget, setDeleteTarget] = useState<MongoArticle | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [breakingIds, setBreakingIds] = useState<Set<string>>(new Set());
  const [sharingId, setSharingId] = useState<string | null>(null);

  const setParam = (key: string, value: string) => {
    setLimit(PAGE_SIZE);
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: true });
  };

  // Search the whole archive, not only the stories already on screen.
  useEffect(() => {
    const id = setTimeout(() => {
      if (searchText.trim() !== q) setParam("q", searchText.trim());
    }, 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const listKey = ["admin-articles", activeTab, q, categoryId, limit] as const;
  const { data: articles = [], isLoading, isFetching, isError, isPlaceholderData } = useQuery({
    queryKey: listKey,
    queryFn: () =>
      mongoApi.getArticles({
        status: activeTab,
        q: q || undefined,
        category_id: categoryId || undefined,
        limit: activeTab === "published" ? limit : 1000,
      }),
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => mongoApi.getCategories(),
    staleTime: 5 * 60 * 1000,
  });
  const { data: counts } = useAdminCounts();

  const hasMore = activeTab === "published" && articles.length >= limit;
  const filtering = Boolean(q || categoryId);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-articles"] });
    queryClient.invalidateQueries({ queryKey: ADMIN_COUNTS_KEY });
  };

  const toggleBreaking = async (article: MongoArticle) => {
    setBreakingIds(prev => new Set(prev).add(article.id));
    try {
      await mongoApi.updateArticle(article.id, { is_breaking: !article.is_breaking });
      queryClient.setQueryData<MongoArticle[]>(listKey, (prev = []) => prev.map(a => a.id === article.id ? { ...a, is_breaking: !article.is_breaking } : a));
      queryClient.invalidateQueries({ queryKey: ["articles"] });
      queryClient.invalidateQueries({ queryKey: ["breaking-news"] });
      queryClient.invalidateQueries({ queryKey: ["admin-breaking-articles"] });
      refresh();
      toast.success(article.is_breaking ? "Removed from breaking news" : "Added to breaking news");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update breaking news");
    } finally {
      setBreakingIds(prev => { const next = new Set(prev); next.delete(article.id); return next; });
    }
  };

  const retryFacebook = async (article: MongoArticle) => {
    setSharingId(article.id);
    try {
      const { facebook_post } = await withSharingSession((token) => mongoApi.shareArticleOnFacebook(article.id, token));
      queryClient.setQueryData<MongoArticle[]>(listKey, (prev = []) => prev.map((a) => (a.id === article.id ? { ...a, facebook_post } : a)));
      if (facebook_post.status === "failed") toast.error(facebook_post.error || "Facebook post failed");
      else toast.success("Shared on Facebook");
    } catch (e) {
      toast.error(article.facebook_post?.status === "unconfirmed" ? "Facebook hasn't confirmed it yet" : e instanceof Error ? e.message : "Could not share on Facebook");
    } finally {
      setSharingId(null);
    }
  };

  const retryX = async (article: MongoArticle) => {
    setSharingId(article.id);
    try {
      const { twitter_post } = await withSharingSession((token) => mongoApi.shareArticleOnX(article.id, token));
      queryClient.setQueryData<MongoArticle[]>(listKey, (prev = []) => prev.map((a) => (a.id === article.id ? { ...a, twitter_post } : a)));
      if (twitter_post.status === "failed") toast.error(twitter_post.error || "X post failed");
      else toast.success("Shared on X");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not share on X");
    } finally {
      setSharingId(null);
    }
  };

  const deleteArticle = async (article: MongoArticle) => {
    setDeleting(true);
    try {
      await mongoApi.deleteArticle(article.id);
      toast.success("Moved to the Recycle Bin");
      setDeleteTarget(null);
      refresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete");
    } finally {
      setDeleting(false);
    }
  };

  const tabCount = (tab: StatusTab): string | null => {
    if (tab === "draft") return counts ? String(counts.drafts) : null;
    if (tab === "scheduled") return counts ? String(counts.scheduled) : null;
    return null;
  };

  return (
    <AdminPage>
      <AdminPageHeader
        title="Articles"
        description="Write, edit and manage stories and breaking news in one place."
        icon={FileText}
        actions={
          <Link
            to="/admin/articles/create"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 font-body text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 sm:w-auto"
          >
            <PenLine className="h-4 w-4" />
            New Article
          </Link>
        }
      />

      {/* Tabs + filters */}
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Article status" className="flex w-full flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1 sm:w-fit">
          {STATUS_TABS.map((tab) => {
            const count = tabCount(tab);
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => setParam("status", tab === "published" ? "" : tab)}
                className={cn(
                  "flex h-9 flex-1 items-center justify-center gap-2 rounded-lg px-4 font-body text-sm font-semibold transition-colors sm:flex-none",
                  activeTab === tab ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {TAB_LABELS[tab]}
                {count !== null && (
                  <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-4", activeTab === tab ? "bg-primary-foreground/20" : "bg-muted")}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <AdminSearchInput value={searchText} onChange={setSearchText} placeholder="Search all headlines…" className="sm:w-64" />
          <Select value={categoryId || "all"} onValueChange={(v) => setParam("category", v === "all" ? "" : v)}>
            <SelectTrigger aria-label="Filter by category" className="h-10 w-full rounded-xl border-border bg-card font-body text-sm sm:w-44">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Result line */}
      {!isLoading && !isError && articles.length > 0 && (
        <p className="mb-3 flex items-center gap-2 font-body text-sm text-muted-foreground" aria-live="polite">
          {filtering
            ? `${articles.length}${hasMore ? "+" : ""} matching ${articles.length === 1 ? "story" : "stories"}`
            : activeTab === "published"
            ? `Showing the latest ${articles.length} published stories`
            : `${articles.length} ${articles.length === 1 ? "story" : "stories"}`}
          {isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        </p>
      )}

      {isLoading ? (
        <AdminListSkeleton rows={6} />
      ) : isError ? (
        <AdminEmptyState icon={FileText} title="Articles could not be loaded" description="Check your connection and try again." action={
          <button type="button" onClick={refresh} className="h-10 rounded-xl border border-border bg-card px-4 font-body text-sm font-semibold hover:bg-muted">Try again</button>
        } />
      ) : articles.length === 0 ? (
        <AdminEmptyState
          icon={FileText}
          title={filtering ? "No stories match your search" : `No ${TAB_LABELS[activeTab].toLowerCase()} stories`}
          description={filtering ? "Try a different headline or category." : activeTab === "draft" ? "Stories you save without publishing will appear here." : activeTab === "scheduled" ? "Stories set to publish later will appear here." : "Publish your first story to see it here."}
          action={
            filtering ? (
              <button type="button" onClick={() => { setSearchText(""); setParams(activeTab === "published" ? {} : { status: activeTab }, { replace: true }); }} className="h-10 rounded-xl border border-border bg-card px-4 font-body text-sm font-semibold hover:bg-muted">Clear filters</button>
            ) : (
              <Link to="/admin/articles/create" className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 font-body text-sm font-semibold text-primary-foreground hover:bg-primary/90"><PenLine className="h-4 w-4" /> New Article</Link>
            )
          }
        />
      ) : (
        <ul className={cn("overflow-hidden rounded-2xl border border-border bg-card transition-opacity", isPlaceholderData && "opacity-50")} aria-busy={isPlaceholderData}>
          {articles.map((article) => {
            const date = article.publication_status === "scheduled"
              ? article.scheduled_for
              : article.published_at || article.updated_at || article.created_at;
            const dateLabel = article.publication_status === "scheduled" ? "Publishes" : article.publication_status === "draft" ? "Edited" : "";
            return (
              <li key={article.id} className="group flex gap-4 border-b border-border p-4 transition-colors last:border-b-0 hover:bg-muted/40 sm:items-center sm:px-5">
                <Link to={`/admin/articles/edit/${article.id}`} tabIndex={-1} aria-hidden="true" className="flex-shrink-0">
                  {article.cover_image_url ? (
                    <img src={article.cover_image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-14 w-20 rounded-xl bg-muted object-cover sm:h-[72px] sm:w-28" />
                  ) : (
                    <span className="flex h-14 w-20 items-center justify-center rounded-xl bg-muted text-muted-foreground/50 sm:h-[72px] sm:w-28">
                      <ImageOff className="h-5 w-5" />
                    </span>
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    {article.categories?.name && (
                      <span className="font-body text-xs font-bold uppercase tracking-wide text-primary">{article.categories.name}</span>
                    )}
                    {article.is_breaking && <AdminBadge tone="breaking">Breaking</AdminBadge>}
                    {article.is_featured && <AdminBadge tone="scheduled"><Star className="mr-1 h-3 w-3" />Featured</AdminBadge>}
                    {article.is_pinned && <AdminBadge tone="neutral"><Pin className="mr-1 h-3 w-3" />Pinned</AdminBadge>}
                  </div>
                  <h3 className="font-heading text-base font-bold leading-snug text-foreground">
                    <Link to={`/admin/articles/edit/${article.id}`} className="line-clamp-2 hover:text-primary focus-visible:text-primary focus-visible:outline-none">
                      {article.title || "Untitled draft"}
                    </Link>
                  </h3>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-[13px] text-muted-foreground">
                    <span>{article.authors?.full_name || "Dominica News"}</span>
                    <span aria-hidden="true">·</span>
                    <span className="whitespace-nowrap">{dateLabel ? `${dateLabel} ` : ""}{formatAdminDate(date)}</span>
                    {article.publication_status === "published" && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" />{(article.view_count || 0).toLocaleString()}</span>
                      </>
                    )}
                  </p>

                  {article.publication_status === "published" && (article.twitter_post || article.facebook_post) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-body text-xs text-muted-foreground">
                      {article.twitter_post && (
                        <span data-testid="article-x-status">
                          {article.twitter_post.status === "scheduled" && `Scheduled on X${article.twitter_post.scheduledFor ? ` · ${formatAdminDate(article.twitter_post.scheduledFor)}` : ""}`}
                          {article.twitter_post.status === "sending" && "Sending to X…"}
                          {article.twitter_post.status === "unconfirmed" && "Sent to X; not confirmed yet. Check @Dominicanewsdm."}
                          {article.twitter_post.status === "posted" && (article.twitter_post.url
                            ? <a href={article.twitter_post.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">Shared on X</a>
                            : "Shared on X")}
                          {article.twitter_post.status === "failed" && (
                            <>
                              <span className="font-medium text-destructive">X share failed: {article.twitter_post.error || "Please try again"}</span>
                              {" "}
                              <button type="button" data-testid="retry-x-share" disabled={sharingId === article.id} onClick={() => retryX(article)} className="font-medium text-primary underline disabled:opacity-50">
                                {sharingId === article.id ? "Trying…" : "Try again"}
                              </button>
                            </>
                          )}
                        </span>
                      )}
                      {article.facebook_post && (
                        <span data-testid="article-facebook-status">
                          {article.facebook_post.status === "scheduled" && `Scheduled on Facebook${article.facebook_post.scheduledFor ? ` · ${formatAdminDate(article.facebook_post.scheduledFor)}` : ""}`}
                          {article.facebook_post.status === "sending" && "Sending to Facebook…"}
                          {article.facebook_post.status === "unconfirmed" && (
                            <>
                              Sent to Facebook; not confirmed yet{" "}
                              <button type="button" disabled={sharingId === article.id} onClick={() => retryFacebook(article)} className="font-medium text-primary underline disabled:opacity-50">
                                {sharingId === article.id ? "Checking…" : "Check"}
                              </button>
                            </>
                          )}
                          {article.facebook_post.status === "posted" && (article.facebook_post.url
                            ? <a href={article.facebook_post.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">Shared on Facebook</a>
                            : "Shared on Facebook")}
                          {article.facebook_post.status === "failed" && (
                            <>
                              <span className="font-medium text-destructive">Facebook share failed{article.facebook_post.error ? `: ${article.facebook_post.error}` : ""}</span>
                              {" "}
                              <button type="button" disabled={sharingId === article.id} onClick={() => retryFacebook(article)} className="font-medium text-primary underline disabled:opacity-50">
                                {sharingId === article.id ? "Trying…" : "Try again"}
                              </button>
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  )}

                  {article.publication_status === "published" && (!article.facebook_post || !article.twitter_post) && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-body text-xs" data-testid="article-share-actions">
                      <span className="text-muted-foreground">Share now:</span>
                      {!article.facebook_post && (
                        <button
                          type="button"
                          data-testid="share-facebook"
                          aria-label={`Share "${article.title}" on Facebook`}
                          disabled={sharingId === article.id}
                          onClick={() => retryFacebook(article)}
                          className="font-medium text-primary underline disabled:opacity-50"
                        >
                          {sharingId === article.id ? "Sharing…" : "Share on Facebook"}
                        </button>
                      )}
                      {!article.twitter_post && (
                        <button
                          type="button"
                          data-testid="share-x"
                          aria-label={`Share "${article.title}" on X`}
                          disabled={sharingId === article.id}
                          onClick={() => retryX(article)}
                          className="font-medium text-primary underline disabled:opacity-50"
                        >
                          {sharingId === article.id ? "Sharing…" : "Share on X"}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-shrink-0 flex-col items-center gap-0.5 sm:flex-row">
                  {article.publication_status === "published" && (
                    <button type="button" aria-label={`Breaking news for "${article.title}"`} aria-pressed={!!article.is_breaking} disabled={breakingIds.has(article.id)} onClick={() => toggleBreaking(article)} className={cn("flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors disabled:opacity-50", article.is_breaking ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-border text-muted-foreground hover:border-destructive/30 hover:text-destructive")}>
                      {breakingIds.has(article.id) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}Breaking
                    </button>
                  )}
                  {article.publication_status === "published" && (
                    <RowAction label="View on website">
                      <a href={`/news/${article.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`View "${article.title}" on the website`} className={ACTION_CLASS}>
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    </RowAction>
                  )}
                  <RowAction label="Edit">
                    <Link to={`/admin/articles/edit/${article.id}`} aria-label={`Edit "${article.title}"`} className={ACTION_CLASS}>
                      <Pencil className="h-4 w-4" />
                    </Link>
                  </RowAction>
                  <RowAction label="Move to Recycle Bin">
                    <button type="button" onClick={() => setDeleteTarget(article)} aria-label={`Delete "${article.title}"`} className={cn(ACTION_CLASS, "hover:bg-destructive/10 hover:text-destructive")}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </RowAction>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && !isLoading && (
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={() => setLimit((l) => l + PAGE_SIZE)}
            disabled={isFetching}
            className="flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-5 font-body text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-60"
          >
            {isFetching && <Loader2 className="h-4 w-4 animate-spin" />}
            Load older stories
          </button>
        </div>
      )}


      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-heading">Move this story to the Recycle Bin?</AlertDialogTitle>
            <AlertDialogDescription className="font-body">
              "{deleteTarget?.title}" will be removed from the website. You can restore it from the Recycle Bin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => { e.preventDefault(); if (deleteTarget) deleteArticle(deleteTarget); }}
            >
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminPage>
  );
};

export default AdminArticlesPage;
