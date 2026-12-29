import { Link, useSearchParams, useLocation, useMatch } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Radio, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, useCallback } from "react";
import { mongoApi } from "@/lib/mongoApi";

const NavBar = () => {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const categoryMatch = useMatch("/category/:slug");
  const activeCat = categoryMatch?.params.slug || searchParams.get("cat");
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => mongoApi.getCategories(),
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });

  const { data: liveUpdates = [] } = useQuery({
    queryKey: ["live-updates-home"],
    queryFn: () => mongoApi.getLiveUpdates(),
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    // On the homepage, Index starts this shared query after the lead story.
    enabled: location.pathname !== "/",
  });

  const hasActiveLive = liveUpdates.some((u) => u.is_live);
  const isHomeActive = location.pathname === "/" && !activeCat;
  const isLiveActive = location.pathname === "/live";

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollerRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);
    return () => {
      el.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, categories.length]);

  const scrollBy = (dir: "left" | "right") => {
    const el = scrollerRef.current;
    if (!el) return;
    const amount = Math.max(200, el.clientWidth * 0.7);
    el.scrollBy({ left: dir === "left" ? -amount : amount, behavior: "smooth" });
  };

  const prefetch = (slug: string | null) => {
    const key = slug || "home";
    queryClient.prefetchQuery({
      queryKey: ["articles", key],
      queryFn: () => {
        const params: Parameters<typeof mongoApi.getArticles>[0] = {
          status: "published",
          limit: 12,
        };
        if (slug) params.category_slug = slug;
        return mongoApi.getArticles(params);
      },
      staleTime: 5 * 60 * 1000,
    });
  };

  const linkBase =
    "relative px-4 py-4 text-[10.5px] font-body font-bold uppercase tracking-[0.14em] transition-all whitespace-nowrap flex-shrink-0";
  const activeClass = "text-primary after:absolute after:bottom-0 after:left-3 after:right-3 after:h-[2px] after:bg-primary after:rounded-full";
  const inactiveClass = "text-foreground/55 hover:text-primary";

  return (
    <nav className="sticky top-0 z-50 glass border-b border-border/30 shadow-sm">
      <div className="relative max-w-7xl mx-auto">
        {/* Left arrow */}
        {canScrollLeft && (
          <button
            type="button"
            aria-label="Scroll categories left"
            onClick={() => scrollBy("left")}
            className="absolute left-0 top-0 bottom-0 z-10 flex items-center justify-center w-9 bg-gradient-to-r from-background via-background/95 to-transparent text-foreground/70 hover:text-primary transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        <div
          ref={scrollerRef}
          className="overflow-x-auto scrollbar-hide scroll-smooth px-4"
        >
        <div className="flex items-center justify-start gap-0.5 w-max min-w-full">

          <Link
            to="/"
            onMouseEnter={() => prefetch(null)}
            className={`${linkBase} ${isHomeActive ? activeClass : inactiveClass}`}
          >
            Home
          </Link>

          {categories
            .filter((cat) => (cat.articles_count ?? 0) > 0)
            .map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                onMouseEnter={() => prefetch(cat.slug)}
                className={`${linkBase} ${activeCat === cat.slug ? activeClass : inactiveClass}`}
              >
                {cat.name}
              </Link>
            ))}

          <Link
            to="/feed"
            className={`${linkBase} ${location.pathname === "/feed" ? activeClass : inactiveClass}`}
          >
            Feed
          </Link>

          <Link
            to="/live"
            className={`${linkBase} flex items-center gap-1.5 ${
              isLiveActive
                ? "text-destructive after:absolute after:bottom-0 after:left-3 after:right-3 after:h-[2px] after:bg-destructive after:rounded-full"
                : "text-foreground/55 hover:text-destructive"
            }`}
          >
            <span className="relative flex items-center">
              <Radio className="h-3.5 w-3.5" />
              {hasActiveLive && (
                <span className="absolute -top-1 -right-1 flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-destructive" />
                </span>
              )}
            </span>
            Live
          </Link>
        </div>
        </div>


        {/* Right arrow */}
        {canScrollRight && (
          <button
            type="button"
            aria-label="Scroll categories right"
            onClick={() => scrollBy("right")}
            className="absolute right-0 top-0 bottom-0 z-10 flex items-center justify-center w-9 bg-gradient-to-l from-background via-background/95 to-transparent text-foreground/70 hover:text-primary transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </nav>
  );
};

export default NavBar;
