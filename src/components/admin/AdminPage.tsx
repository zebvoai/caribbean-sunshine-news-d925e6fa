import type { ElementType, ReactNode } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shared page frame so every CMS screen has the same width, spacing and heading. */
export const AdminPage = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn("admin-page", className)}>{children}</div>
);

interface AdminPageHeaderProps {
  title: string;
  description?: ReactNode;
  icon?: ElementType;
  /** Use for screens about destructive or urgent content. */
  tone?: "primary" | "destructive";
  actions?: ReactNode;
}

export const AdminPageHeader = ({ title, description, icon: Icon, tone = "primary", actions }: AdminPageHeaderProps) => (
  <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex min-w-0 items-center gap-3.5">
      {Icon && (
        <div
          className={cn(
            "flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border",
            tone === "destructive"
              ? "border-destructive/15 bg-destructive/10 text-destructive"
              : "border-primary/15 bg-primary/10 text-primary",
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      )}
      <div className="min-w-0">
        <h1 className="admin-title">{title}</h1>
        {description && <p className="admin-subtitle">{description}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

interface AdminEmptyStateProps {
  icon: ElementType;
  title: string;
  description?: string;
  action?: ReactNode;
}

export const AdminEmptyState = ({ icon: Icon, title, description, action }: AdminEmptyStateProps) => (
  <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center">
    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/60">
      <Icon className="h-6 w-6 text-muted-foreground/50" />
    </div>
    <p className="font-heading text-lg font-bold text-foreground">{title}</p>
    {description && <p className="mx-auto mt-1.5 max-w-sm font-body text-sm text-muted-foreground">{description}</p>}
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </div>
);

export const AdminListSkeleton = ({ rows = 5, className }: { rows?: number; className?: string }) => (
  <div className="space-y-3" aria-busy="true" aria-label="Loading">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className={cn("skeleton-shimmer h-24 rounded-2xl border border-border/40", className)} />
    ))}
  </div>
);

interface AdminSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}

export const AdminSearchInput = ({ value, onChange, placeholder, className }: AdminSearchInputProps) => (
  <div className={cn("relative w-full sm:max-w-xs", className)}>
    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="h-10 w-full rounded-xl border border-border bg-card pl-10 pr-3 font-body text-sm text-foreground placeholder:text-muted-foreground/60 transition-colors hover:border-foreground/20 focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/20"
    />
  </div>
);

const STATUS_STYLES: Record<string, string> = {
  published: "border-primary/20 bg-primary/10 text-primary",
  scheduled: "border-secondary/20 bg-secondary/10 text-secondary",
  draft: "border-border bg-muted text-muted-foreground",
  breaking: "border-destructive/20 bg-destructive/10 text-destructive",
  live: "border-destructive/20 bg-destructive/10 text-destructive",
  neutral: "border-border bg-muted text-muted-foreground",
};

export const AdminBadge = ({ tone, children }: { tone: keyof typeof STATUS_STYLES | string; children: ReactNode }) => (
  <span
    className={cn(
      "inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-body text-[11px] font-semibold capitalize leading-4",
      STATUS_STYLES[tone] || STATUS_STYLES.neutral,
    )}
  >
    {children}
  </span>
);
