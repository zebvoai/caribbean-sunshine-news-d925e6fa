import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Search, Menu, X, FileText, Users, FolderOpen, LayoutDashboard, Zap, Radio, Calendar, Trash2,
  BarChart3, BookOpen, CornerDownLeft, PenLine, HardDriveDownload, Loader2,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { mongoApi } from "@/lib/mongoApi";
import { cn } from "@/lib/utils";
import { AdminBadge } from "./AdminPage";

interface AdminTopBarProps {
  onMenuToggle?: () => void;
}

const routeTitles: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/articles": "Articles",
  "/admin/articles/create": "New Article",
  "/admin/categories": "Categories",
  "/admin/authors": "Authors",
  "/admin/pages": "Pages",
  "/admin/breaking": "Breaking News",
  "/admin/live": "Live Updates",
  "/admin/analytics": "Analytics",
  "/admin/schedule": "Schedule",
  "/admin/trash": "Recycle Bin",
  "/admin/backup": "Image Backup",
};

interface SearchItem {
  label: string;
  hint: string;
  path: string;
  icon: React.ElementType;
  keywords: string[];
  status?: string;
}

const searchItems: SearchItem[] = [
  { label: "New Article", hint: "Write a story", path: "/admin/articles/create", icon: PenLine, keywords: ["create", "write", "compose", "post"] },
  { label: "Dashboard", hint: "Overview", path: "/admin", icon: LayoutDashboard, keywords: ["home", "overview"] },
  { label: "Articles", hint: "All stories", path: "/admin/articles", icon: FileText, keywords: ["posts", "content", "news", "drafts"] },
  { label: "Live Updates", hint: "Live coverage", path: "/admin/live", icon: Radio, keywords: ["blog", "realtime", "live"] },
  { label: "Breaking News", hint: "Ticker stories", path: "/admin/articles?status=breaking", icon: Zap, keywords: ["urgent", "alert", "ticker"] },
  { label: "Schedule", hint: "Queued stories", path: "/admin/schedule", icon: Calendar, keywords: ["publish", "queue", "later"] },
  { label: "Categories", hint: "Sections", path: "/admin/categories", icon: FolderOpen, keywords: ["topics", "sections"] },
  { label: "Authors", hint: "Reporters", path: "/admin/authors", icon: Users, keywords: ["writers", "contributors", "team"] },
  { label: "Pages", hint: "About, Privacy…", path: "/admin/pages", icon: BookOpen, keywords: ["static", "about", "contact"] },
  { label: "Analytics", hint: "Views and trends", path: "/admin/analytics", icon: BarChart3, keywords: ["stats", "views", "traffic"] },
  { label: "Recycle Bin", hint: "Deleted stories", path: "/admin/trash", icon: Trash2, keywords: ["deleted", "restore", "trash"] },
  { label: "Image Backup", hint: "Photo copies", path: "/admin/backup", icon: HardDriveDownload, keywords: ["photos", "mirror"] },
];

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

const AdminTopBar = ({ onMenuToggle }: AdminTopBarProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const title = routeTitles[location.pathname] || (location.pathname.startsWith("/admin/articles/edit") ? "Edit Article" : "");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const term = query.trim();
  const debouncedTerm = useDebounced(term, 250);
  const storySearchOn = searchOpen && debouncedTerm.length >= 2;

  const { data: stories = [], isFetching: storiesLoading } = useQuery({
    queryKey: ["admin-search-stories", debouncedTerm],
    queryFn: () => mongoApi.getArticles({ status: "all", q: debouncedTerm, limit: 6 }),
    enabled: storySearchOn,
    staleTime: 30 * 1000,
  });

  const sections = term
    ? searchItems.filter((item) => {
        const q = term.toLowerCase();
        return item.label.toLowerCase().includes(q) || item.keywords.some((k) => k.includes(q));
      })
    : searchItems;

  const storyItems: SearchItem[] = storySearchOn && term.length >= 2
    ? stories.map((a) => ({
        label: a.title,
        hint: "Story",
        path: `/admin/articles/edit/${a.id}`,
        icon: FileText,
        keywords: [],
        status: a.publication_status,
      }))
    : [];

  const results = [...storyItems, ...sections];

  const openSearch = useCallback(() => {
    setSearchOpen(true);
    setQuery("");
    setSelectedIdx(0);
  }, []);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setQuery("");
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        if (searchOpen) closeSearch();
        else openSearch();
      }
      if (e.key === "Escape" && searchOpen) closeSearch();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [searchOpen, openSearch, closeSearch]);

  useEffect(() => {
    if (searchOpen) setTimeout(() => inputRef.current?.focus(), 50);
  }, [searchOpen]);

  const handleSelect = (path: string) => {
    navigate(path);
    closeSearch();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && results[selectedIdx]) {
      handleSelect(results[selectedIdx].path);
    }
  };

  const renderRow = (item: SearchItem, idx: number) => {
    const Icon = item.icon;
    const selected = idx === selectedIdx;
    return (
      <button
        key={item.path}
        type="button"
        role="option"
        aria-selected={selected}
        onClick={() => handleSelect(item.path)}
        onMouseEnter={() => setSelectedIdx(idx)}
        className={cn(
          "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left font-body text-sm transition-colors",
          selected ? "bg-primary/10 text-foreground" : "text-foreground hover:bg-muted/60",
        )}
      >
        <span className={cn("flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg", selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.label}</span>
          {!item.status && <span className="block truncate text-xs text-muted-foreground">{item.hint}</span>}
        </span>
        {item.status && <AdminBadge tone={item.status}>{item.status}</AdminBadge>}
        {selected && <CornerDownLeft className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />}
      </button>
    );
  };

  return (
    <>
      <header className="flex h-16 flex-shrink-0 items-center gap-3 border-b border-border bg-card/90 px-4 backdrop-blur md:px-8">
        <button
          type="button"
          onClick={onMenuToggle}
          className="rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <p className="min-w-0 truncate font-body text-sm font-semibold text-foreground" data-testid="admin-topbar-title">
          {title}
        </p>

        <button
          type="button"
          onClick={openSearch}
          aria-label="Search the CMS"
          className="ml-auto flex h-10 items-center gap-2.5 rounded-xl border border-border bg-background px-3 font-body text-sm text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground sm:w-72"
        >
          <Search className="h-4 w-4 flex-shrink-0" />
          <span className="hidden flex-1 text-left sm:block">Search stories and sections</span>
          <kbd className="hidden rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:block">⌘K</kbd>
        </button>

      </header>

      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Search the CMS">
          <div className="absolute inset-0 bg-foreground/40 backdrop-blur-sm" onClick={closeSearch} />

          <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 border-b border-border px-5 py-4">
              {storiesLoading ? <Loader2 className="h-4 w-4 flex-shrink-0 animate-spin text-muted-foreground" /> : <Search className="h-4 w-4 flex-shrink-0 text-muted-foreground" />}
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setSelectedIdx(0); }}
                onKeyDown={handleKeyDown}
                placeholder="Search a headline or jump to a section…"
                aria-label="Search a headline or jump to a section"
                className="flex-1 bg-transparent font-body text-[15px] text-foreground outline-none placeholder:text-muted-foreground/70"
              />
              <button type="button" onClick={closeSearch} aria-label="Close search" className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2" role="listbox">
              {results.length === 0 ? (
                <div className="px-5 py-10 text-center font-body text-sm text-muted-foreground">
                  {storiesLoading || term !== debouncedTerm ? "Searching…" : `Nothing found for "${term}"`}
                </div>
              ) : (
                <>
                  {storyItems.length > 0 && (
                    <>
                      <p className="px-3 pb-1 pt-2 font-body text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70">Stories</p>
                      {storyItems.map((item, i) => renderRow(item, i))}
                    </>
                  )}
                  {sections.length > 0 && (
                    <>
                      <p className="px-3 pb-1 pt-2 font-body text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70">{term ? "Sections" : "Jump to"}</p>
                      {sections.map((item, i) => renderRow(item, storyItems.length + i))}
                    </>
                  )}
                </>
              )}
            </div>

            <div className="hidden items-center gap-4 border-t border-border px-5 py-3 font-body text-xs text-muted-foreground sm:flex">
              <span><kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono">↑↓</kbd> Move</span>
              <span><kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono">↵</kbd> Open</span>
              <span><kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono">Esc</kbd> Close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AdminTopBar;
