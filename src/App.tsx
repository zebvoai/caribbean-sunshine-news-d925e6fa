import { lazy, useState, useCallback, useEffect, Suspense } from "react";
import { Helmet } from "react-helmet-async";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useParams } from "react-router-dom";
import DelayedLoader from "./components/DelayedLoader";
import ScrollToTop from "./components/ScrollToTop";
import AdsRouteControl from "./components/AdsRouteControl";
import Index from "./pages/Index";
import { lazyRoute, lazyNamed, installLinkPrefetch } from "./lib/routePrefetch";

const DeferredToasts = lazy(() => import("./components/DeferredToasts"));

const starts = (p: string) => (path: string) => path.startsWith(p);
const is = (p: string) => (path: string) => path === p;
const isAdmin = starts("/admin");

const ArticlePage = lazyRoute(starts("/news/"), () => import("./pages/ArticlePage"), 0);
const SearchPage = lazyRoute(is("/search"), () => import("./pages/SearchPage"));
const LiveUpdatesListPage = lazyRoute(is("/live"), () => import("./pages/LiveUpdatesListPage"), 0);
const LiveUpdatePage = lazyRoute(starts("/live/"), () => import("./pages/LiveUpdatePage"));
const DynamicPage = lazyRoute(starts("/page/"), () => import("./pages/DynamicPage"));
const EventLandingPage = lazyRoute((p) => /^\/(dominica-carnival|wcmf|miss-dominica)-/.test(p), () => import("./pages/EventLandingPage"), 2);
const ObituariesPage = lazyRoute(is("/obituaries"), () => import("./pages/ObituariesPage"));
const PersonPage = lazyRoute(starts("/people/"), () => import("./pages/PersonPage"), 2);
const AuthorPage = lazyRoute(starts("/author/"), () => import("./pages/AuthorPage"));
const AuthorsPage = lazyRoute(is("/authors"), () => import("./pages/AuthorsPage"));
const FeedPage = lazyRoute(is("/feed"), () => import("./pages/FeedPage"));
const TagPage = lazyRoute(starts("/tag/"), () => import("./pages/TagPage"));
const NotFound = lazyRoute(() => false, () => import("./pages/NotFound"), 3);
// React Router v6 can't match partial segments like "/wcmf-:year", so parse event slugs here.
const EVENT_SLUG = /^(dominica-carnival|wcmf|miss-dominica)-(\d{4})$/;
const EventRoute = () => {
  const { eventSlug = "" } = useParams();
  const m = EVENT_SLUG.exec(eventSlug);
  if (!m) return <NotFound />;
  return <EventLandingPage eventKey={m[1] as "dominica-carnival" | "wcmf" | "miss-dominica"} year={m[2]} />;
};
const statics = () => import("./pages/staticLandings");
const staticTest = (p: string) => ["/roseau-news", "/portsmouth-news", "/hurricane-season-dominica", "/dominica-elections"].includes(p);
const RoseauNewsPage = lazyNamed(staticTest, statics, "RoseauNewsPage");
const PortsmouthNewsPage = lazyNamed(staticTest, statics, "PortsmouthNewsPage");
const HurricaneSeasonPage = lazyNamed(staticTest, statics, "HurricaneSeasonPage");
const ElectionsPage = lazyNamed(staticTest, statics, "ElectionsPage");

// Admin chunks: prefetched only on intent (priority 9 = last during idle).
const A = (l: () => Promise<any>) => lazyRoute(isAdmin, l, 9);
const AdminLayout = A(() => import("./components/admin/AdminLayout"));
const AdminAuthGuard = A(() => import("./components/admin/AdminAuthGuard"));
const AdminLoginPage = A(() => import("./pages/admin/AdminLoginPage"));
const AdminDashboard = A(() => import("./pages/admin/AdminDashboard"));
const AdminArticlesPage = A(() => import("./pages/admin/AdminArticlesPage"));
const CreateArticlePage = A(() => import("./pages/admin/CreateArticlePage"));
const EditArticlePage = A(() => import("./pages/admin/EditArticlePage"));
const AdminAuthorsPage = A(() => import("./pages/admin/AdminAuthorsPage"));
const AdminCategoriesPage = A(() => import("./pages/admin/AdminCategoriesPage"));
const AdminPagesPage = A(() => import("./pages/admin/AdminPagesPage"));
const AdminAnalyticsPage = A(() => import("./pages/admin/AdminAnalyticsPage"));
const AdminLiveUpdatesPage = A(() => import("./pages/admin/AdminLiveUpdatesPage"));
const AdminSchedulePage = A(() => import("./pages/admin/AdminSchedulePage"));
const AdminTrashPage = A(() => import("./pages/admin/AdminTrashPage"));
const AdminBackupPage = A(() => import("./pages/admin/AdminBackupPage"));

const queryClient = new QueryClient();

const App = () => {
  const [loadToasts, setLoadToasts] = useState(false);

  useEffect(() => {
    const idle = (window as any).requestIdleCallback;
    if (idle) {
      const id = idle(() => setLoadToasts(true), { timeout: 1500 });
      return () => (window as any).cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => setLoadToasts(true), 300);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    installLinkPrefetch();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Helmet>
          <meta property="og:image" content="https://www.dominicanews.dm/og-image.jpg" />
          <meta name="twitter:image" content="https://www.dominicanews.dm/og-image.jpg" />
        </Helmet>
        {loadToasts && <Suspense fallback={null}><DeferredToasts /></Suspense>}
        <BrowserRouter>
          <ScrollToTop />
          <AdsRouteControl />
          <Suspense fallback={<DelayedLoader delay={200} />}>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/category/:slug" element={<Index />} />
            <Route path="/news/:slug" element={<ArticlePage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/live" element={<LiveUpdatesListPage />} />
            <Route path="/live/:slug" element={<LiveUpdatePage />} />
            <Route path="/page/:slug" element={<DynamicPage />} />
            <Route path="/obituaries" element={<ObituariesPage />} />
            <Route path="/people/:slug" element={<PersonPage />} />
            <Route path="/authors" element={<AuthorsPage />} />
            <Route path="/feed" element={<FeedPage />} />
            <Route path="/author/:slug" element={<AuthorPage />} />
            <Route path="/tag/:slug" element={<TagPage />} />
            <Route path="/roseau-news" element={<RoseauNewsPage />} />
            <Route path="/portsmouth-news" element={<PortsmouthNewsPage />} />
            <Route path="/hurricane-season-dominica" element={<HurricaneSeasonPage />} />
            <Route path="/dominica-elections" element={<ElectionsPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin" element={<AdminAuthGuard><AdminLayout /></AdminAuthGuard>}>
              <Route index element={<AdminDashboard />} />
              <Route path="articles" element={<AdminArticlesPage />} />
              <Route path="articles/create" element={<CreateArticlePage />} />
              <Route path="articles/edit/:id" element={<EditArticlePage />} />
              <Route path="authors" element={<AdminAuthorsPage />} />
              <Route path="categories" element={<AdminCategoriesPage />} />
              <Route path="pages" element={<AdminPagesPage />} />
              <Route path="breaking" element={<Navigate to="/admin/articles" replace />} />
              <Route path="tags" element={<Navigate to="/admin/articles" replace />} />
              <Route path="live" element={<AdminLiveUpdatesPage />} />
              <Route path="settings" element={<Navigate to="/admin/articles" replace />} />
              <Route path="analytics" element={<AdminAnalyticsPage />} />
              <Route path="schedule" element={<AdminSchedulePage />} />
              <Route path="trash" element={<AdminTrashPage />} />
              <Route path="backup" element={<AdminBackupPage />} />
              <Route path="google-news" element={<Navigate to="/admin/articles" replace />} />
            </Route>
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="/:eventSlug" element={<EventRoute />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
