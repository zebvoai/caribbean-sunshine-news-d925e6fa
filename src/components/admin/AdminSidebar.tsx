import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  FileText,
  Tag,
  Users,
  FileStack,
  Zap,
  Radio,
  BarChart2,
  Calendar,
  Trash2,
  HardDriveDownload,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  PenLine,
  ExternalLink,
} from "lucide-react";
import type { ElementType } from "react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ADMIN_COUNTS_KEY, useAdminCounts } from "@/hooks/useAdminCounts";
import dominicaLogo from "@/assets/dominica_logo.webp";

type CountKey = "drafts" | "scheduled" | "live";

interface NavItem {
  title: string;
  url: string;
  icon: ElementType;
  count?: CountKey;
  /** What the number means, read out to screen readers and shown on hover. */
  countLabel?: string;
}

const mainNav: NavItem[] = [
  { title: "Dashboard", url: "/admin", icon: LayoutDashboard },
  { title: "Articles", url: "/admin/articles", icon: FileText, count: "drafts", countLabel: "drafts" },
  { title: "Categories", url: "/admin/categories", icon: Tag },
  { title: "Authors", url: "/admin/authors", icon: Users },
];

const contentNav: NavItem[] = [
  { title: "Live Updates", url: "/admin/live", icon: Radio, count: "live", countLabel: "live now" },
  { title: "Breaking News", url: "/admin/breaking", icon: Zap },
  { title: "Schedule", url: "/admin/schedule", icon: Calendar, count: "scheduled", countLabel: "scheduled" },
  { title: "Pages", url: "/admin/pages", icon: FileStack },
];

const settingsNav: NavItem[] = [
  { title: "Analytics", url: "/admin/analytics", icon: BarChart2 },
  { title: "Recycle Bin", url: "/admin/trash", icon: Trash2 },
  { title: "Image Backup", url: "/admin/backup", icon: HardDriveDownload },
];

/** Shows a label beside the icon only while the sidebar is collapsed. */
const CollapsedTip = ({ label, collapsed, children }: { label: string; collapsed: boolean; children: React.ReactElement }) => {
  if (!collapsed) return children;
  return (
    <Tooltip delayDuration={100} disableHoverableContent>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" className="font-body text-xs">{label}</TooltipContent>
    </Tooltip>
  );
};

interface NavSectionProps {
  label: string;
  items: NavItem[];
  collapsed: boolean;
  counts?: Record<CountKey, number>;
  onNavigate?: () => void;
}

const NavSection = ({ label, items, collapsed, counts, onNavigate }: NavSectionProps) => {
  const location = useLocation();

  return (
    <div className="mb-1">
      {collapsed ? (
        <div className="mx-3 my-3 border-t border-border/50" />
      ) : (
        <p className="px-5 pb-1.5 pt-5 font-body text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70">
          {label}
        </p>
      )}
      <ul className="space-y-0.5 px-2.5">
        {items.map((item) => {
          const active = item.url === "/admin" ? location.pathname === "/admin" : location.pathname.startsWith(item.url);
          const count = item.count && counts ? counts[item.count] : 0;
          const isLive = item.count === "live";
          return (
            <li key={item.url}>
              <CollapsedTip label={count ? `${item.title} · ${count} ${item.countLabel}` : item.title} collapsed={collapsed}>
                <NavLink
                  to={item.url}
                  onClick={onNavigate}
                  aria-label={collapsed ? item.title : undefined}
                  className={cn(
                    "group relative flex h-10 items-center gap-3 rounded-xl px-3 font-body text-sm font-medium transition-colors",
                    collapsed && "justify-center px-0",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <item.icon className="h-[18px] w-[18px] flex-shrink-0" />
                  {!collapsed && <span className="flex-1 truncate">{item.title}</span>}
                  {count > 0 && !collapsed && (
                    <span
                      title={`${count} ${item.countLabel}`}
                      className={cn(
                        "inline-flex min-w-[22px] items-center justify-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-4",
                        isLive
                          ? "bg-destructive text-destructive-foreground"
                          : active
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-muted text-muted-foreground group-hover:bg-background",
                      )}
                    >
                      {isLive && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-destructive-foreground" />}
                      {isLive ? "Live" : count}
                      <span className="sr-only"> {item.countLabel}</span>
                    </span>
                  )}
                  {count > 0 && collapsed && (
                    <span className={cn("absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-card", isLive ? "animate-pulse bg-destructive" : "bg-secondary")} />
                  )}
                </NavLink>
              </CollapsedTip>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

interface AdminSidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
}

const AdminSidebar = ({ collapsed, onToggle, onNavigate }: AdminSidebarProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: counts } = useAdminCounts();

  // Saving or deleting a story happens on other screens, so refresh the numbers when the editor moves on.
  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ADMIN_COUNTS_KEY });
  }, [location.pathname, queryClient]);

  const handleLogout = () => {
    sessionStorage.removeItem("admin_authenticated");
    sessionStorage.removeItem("cms_ai_session");
    onNavigate?.();
    navigate("/admin/login");
  };

  return (
    <aside
      className={cn(
        "relative flex h-full flex-shrink-0 flex-col border-r border-border bg-card transition-[width] duration-200 ease-out",
        collapsed ? "w-[68px]" : "w-64",
      )}
    >
      {/* Brand */}
      <div className={cn("flex h-16 flex-shrink-0 items-center gap-3 border-b border-border px-4", collapsed && "justify-center px-0")}>
        <Link to="/admin" onClick={onNavigate} className="flex min-w-0 items-center gap-3" aria-label="Dominica News CMS dashboard">
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/10">
            <img src={dominicaLogo} alt="" className="h-6 w-6 object-contain" />
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate font-heading text-[15px] font-bold leading-tight text-foreground">Dominica News</span>
              <span className="block font-body text-xs leading-tight text-muted-foreground">Newsroom CMS</span>
            </span>
          )}
        </Link>
      </div>

      {/* Primary action */}
      <div className={cn("px-2.5 pt-4", collapsed && "px-2")}>
        <CollapsedTip label="New Article" collapsed={collapsed}>
          <Link
            to="/admin/articles/create"
            onClick={onNavigate}
            aria-label="New Article"
            className={cn(
              "flex h-10 items-center justify-center gap-2 rounded-xl bg-foreground font-body text-sm font-semibold text-background shadow-sm transition-colors hover:bg-foreground/85",
            )}
          >
            <PenLine className="h-4 w-4" />
            {!collapsed && <span>New Article</span>}
          </Link>
        </CollapsedTip>
      </div>

      {/* Navigation */}
      <nav className="scrollbar-hide flex-1 overflow-y-auto pb-3" aria-label="CMS sections">
        <NavSection label="Editorial" items={mainNav} collapsed={collapsed} counts={counts} onNavigate={onNavigate} />
        <NavSection label="Newsroom" items={contentNav} collapsed={collapsed} counts={counts} onNavigate={onNavigate} />
        <NavSection label="System" items={settingsNav} collapsed={collapsed} counts={counts} onNavigate={onNavigate} />
      </nav>

      {/* Footer */}
      <div className="space-y-0.5 border-t border-border p-2.5">
        <CollapsedTip label="View website" collapsed={collapsed}>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View website"
            className={cn("flex h-10 items-center gap-3 rounded-xl px-3 font-body text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", collapsed && "justify-center px-0")}
          >
            <ExternalLink className="h-[18px] w-[18px] flex-shrink-0" />
            {!collapsed && <span>View website</span>}
          </a>
        </CollapsedTip>
        <CollapsedTip label={collapsed ? "Expand sidebar" : "Collapse sidebar"} collapsed={collapsed}>
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn("hidden h-10 w-full items-center gap-3 rounded-xl px-3 font-body text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:flex", collapsed && "justify-center px-0")}
          >
            {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px] flex-shrink-0" /> : <PanelLeftClose className="h-[18px] w-[18px] flex-shrink-0" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </CollapsedTip>
        <CollapsedTip label="Log out" collapsed={collapsed}>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Log out"
            className={cn("flex h-10 w-full items-center gap-3 rounded-xl px-3 font-body text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive", collapsed && "justify-center px-0")}
          >
            <LogOut className="h-[18px] w-[18px] flex-shrink-0" />
            {!collapsed && <span>Log out</span>}
          </button>
        </CollapsedTip>
      </div>
    </aside>
  );
};

export default AdminSidebar;
