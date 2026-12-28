import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  FileText, Eye, PenLine, Zap, Radio, Calendar, ArrowRight, ExternalLink,
  FilePen, AlertTriangle, CheckCircle2, TrendingUp, ImageOff, Newspaper,
} from "lucide-react";
import type { ElementType } from "react";
import { formatDistanceToNow } from "date-fns";
import { mongoApi, MongoArticle } from "@/lib/mongoApi";
import { cn } from "@/lib/utils";
import { AdminBadge, AdminEmptyState, AdminPage } from "@/components/admin/AdminPage";
import { compactNumber, dominicaHour, dominicaToday, formatAdminDate } from "@/lib/adminFormat";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const Thumb = ({ article }: { article: MongoArticle }) =>
  article.cover_image_url ? (
    <img src={article.cover_image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-12 w-16 flex-shrink-0 rounded-lg bg-muted object-cover" />
  ) : (
    <span className="flex h-12 w-16 flex-shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground/50">
      <ImageOff className="h-4 w-4" />
    </span>
  );

const Panel = ({ title, icon: Icon, action, children, className }: { title: string; icon: ElementType; action?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={cn("rounded-2xl border border-border bg-card", className)}>
    <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
      <h2 className="flex items-center gap-2 font-heading text-base font-bold text-foreground">
        <Icon className="h-4 w-4 text-primary" />
        {title}
      </h2>
      {action}
    </div>
    {children}
  </section>
);

const AdminDashboard = () => {
  const { data: allArticles = [], isLoading } = useQuery({
    queryKey: ["dashboard-all-articles"],
    queryFn: () => mongoApi.getAdminArticles(500),
    staleTime: 60 * 1000,
  });

  const { data: liveUpdates = [] } = useQuery({
    queryKey: ["admin-live-updates"],
    queryFn: () => mongoApi.getLiveUpdates(),
    staleTime: 60 * 1000,
  });

  const now = Date.now();
  const published = allArticles.filter((a) => a.publication_status === "published");
  const drafts = allArticles.filter((a) => a.publication_status === "draft");
  const scheduled = allArticles
    .filter((a) => a.publication_status === "scheduled")
    .sort((a, b) => new Date(a.scheduled_for || 0).getTime() - new Date(b.scheduled_for || 0).getTime());
  const thisWeek = published.filter((a) => a.published_at && now - new Date(a.published_at).getTime() < WEEK_MS);
  const weekViews = thisWeek.reduce((sum, a) => sum + (a.view_count || 0), 0);
  const failedShares = published.filter((a) => a.facebook_post?.status === "failed" || a.twitter_post?.status === "failed");
  const activeLive = liveUpdates.filter((l) => l.is_live);
  const topStories = [...thisWeek].sort((a, b) => (b.view_count || 0) - (a.view_count || 0)).slice(0, 5);
  const latest = [...allArticles]
    .sort((a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime())
    .slice(0, 7);

  const hour = dominicaHour();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const stats = [
    { label: "Published this week", value: String(thisWeek.length), icon: Newspaper, to: "/admin/articles" },
    { label: "Views on this week’s stories", value: compactNumber(weekViews), icon: Eye, to: "/admin/analytics" },
    { label: "Drafts in progress", value: String(drafts.length), icon: FilePen, to: "/admin/articles?status=draft" },
    { label: "Scheduled", value: String(scheduled.length), icon: Calendar, to: "/admin/schedule" },
  ];

  const attention: { key: string; icon: ElementType; tone: "live" | "warn" | "info"; title: string; detail: string; to: string; cta: string }[] = [];
  activeLive.forEach((l) =>
    attention.push({ key: `live-${l.id}`, icon: Radio, tone: "live", title: "Live coverage is running", detail: l.title, to: "/admin/live", cta: "Post an update" }),
  );
  if (failedShares.length > 0)
    attention.push({
      key: "shares", icon: AlertTriangle, tone: "warn",
      title: `${failedShares.length} ${failedShares.length === 1 ? "story" : "stories"} did not reach social media`,
      detail: failedShares[0].title, to: "/admin/articles", cta: "Review",
    });
  if (scheduled[0])
    attention.push({
      key: "scheduled", icon: Calendar, tone: "info",
      title: `Next scheduled story: ${formatAdminDate(scheduled[0].scheduled_for)}`,
      detail: scheduled[0].title, to: "/admin/schedule", cta: "Open schedule",
    });
  if (drafts.length > 0)
    attention.push({
      key: "drafts", icon: FilePen, tone: "info",
      title: `${drafts.length} ${drafts.length === 1 ? "draft is" : "drafts are"} waiting to be finished`,
      detail: drafts[0].title || "Untitled draft", to: "/admin/articles?status=draft", cta: "Continue writing",
    });

  const quickActions = [
    { label: "Write a story", description: "Start a new article", icon: PenLine, to: "/admin/articles/create" },
    { label: "Go live", description: "Start or update live coverage", icon: Radio, to: "/admin/live" },
    { label: "Breaking news", description: "Manage the ticker", icon: Zap, to: "/admin/articles?status=breaking" },
    { label: "Schedule a story", description: "Publish automatically later", icon: Calendar, to: "/admin/schedule" },
  ];

  return (
    <AdminPage>
      {/* Greeting */}
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-body text-sm font-medium text-muted-foreground">{dominicaToday()} · Dominica time (AST)</p>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-foreground">{greeting}</h1>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 font-body text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            <ExternalLink className="h-4 w-4" /> View website
          </a>
          <Link
            to="/admin/articles/create"
            className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 font-body text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
          >
            <PenLine className="h-4 w-4" /> New Article
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            to={stat.to}
            className="group rounded-2xl border border-border bg-card p-4 transition-all hover:border-primary/30 hover:shadow-md sm:p-5"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <stat.icon className="h-[18px] w-[18px]" />
              </span>
              <ArrowRight className="h-4 w-4 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />
            </div>
            {isLoading ? (
              <div className="skeleton-shimmer mt-4 h-8 w-16 rounded-lg" />
            ) : (
              <p className="mt-4 font-heading text-3xl font-bold leading-none tabular-nums text-foreground" data-testid={`stat-${stat.label}`}>{stat.value}</p>
            )}
            <p className="mt-2 font-body text-sm text-muted-foreground">{stat.label}</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Needs attention */}
          <Panel title="Needs your attention" icon={CheckCircle2}>
            {isLoading ? (
              <div className="space-y-3 p-5">
                <div className="skeleton-shimmer h-14 rounded-xl" />
                <div className="skeleton-shimmer h-14 rounded-xl" />
              </div>
            ) : attention.length === 0 ? (
              <p className="flex items-center gap-2 px-5 py-6 font-body text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-primary" /> You're all caught up — nothing is waiting on you.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {attention.map((item) => (
                  <li key={item.key}>
                    <Link to={item.to} className="group flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-muted/50">
                      <span
                        className={cn(
                          "flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl",
                          item.tone === "info" ? "bg-secondary/10 text-secondary" : "bg-destructive/10 text-destructive",
                        )}
                      >
                        <item.icon className={cn("h-[18px] w-[18px]", item.tone === "live" && "animate-pulse")} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-body text-sm font-semibold text-foreground">{item.title}</span>
                        <span className="block truncate font-body text-sm text-muted-foreground">{item.detail}</span>
                      </span>
                      <span className="hidden flex-shrink-0 items-center gap-1 font-body text-sm font-semibold text-primary sm:flex">
                        {item.cta} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* Recently worked on */}
          <Panel
            title="Recently worked on"
            icon={FileText}
            action={<Link to="/admin/articles" className="flex items-center gap-1 font-body text-sm font-semibold text-primary hover:underline">All articles <ArrowRight className="h-3.5 w-3.5" /></Link>}
          >
            {isLoading ? (
              <div className="space-y-3 p-5">
                {[...Array(5)].map((_, i) => <div key={i} className="skeleton-shimmer h-12 rounded-xl" />)}
              </div>
            ) : latest.length === 0 ? (
              <div className="p-5">
                <AdminEmptyState icon={FileText} title="No stories yet" description="Your newest work will appear here." />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {latest.map((a) => (
                  <li key={a.id}>
                    <Link to={`/admin/articles/edit/${a.id}`} className="group flex items-center gap-3.5 px-5 py-3 transition-colors hover:bg-muted/50">
                      <Thumb article={a} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-body text-sm font-semibold text-foreground group-hover:text-primary">{a.title || "Untitled draft"}</span>
                        <span className="mt-0.5 flex items-center gap-2 font-body text-xs text-muted-foreground">
                          <span>Edited {formatDistanceToNow(new Date(a.updated_at || a.created_at || now), { addSuffix: true })}</span>
                          {a.publication_status === "published" && (
                            <span className="flex items-center gap-1"><Eye className="h-3 w-3" />{(a.view_count || 0).toLocaleString()}</span>
                          )}
                        </span>
                      </span>
                      <span className="flex flex-shrink-0 items-center gap-1.5">
                        {a.is_breaking && <AdminBadge tone="breaking">Breaking</AdminBadge>}
                        <AdminBadge tone={a.publication_status}>{a.publication_status}</AdminBadge>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          {/* Quick actions */}
          <Panel title="Quick actions" icon={Zap}>
            <ul className="p-2">
              {quickActions.map((action) => (
                <li key={action.label}>
                  <Link to={action.to} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-muted">
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-muted text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <action.icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-body text-sm font-semibold text-foreground">{action.label}</span>
                      <span className="block font-body text-xs text-muted-foreground">{action.description}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          {/* Top stories */}
          <Panel title="Most read this week" icon={TrendingUp}>
            {isLoading ? (
              <div className="space-y-3 p-5">
                {[...Array(4)].map((_, i) => <div key={i} className="skeleton-shimmer h-9 rounded-lg" />)}
              </div>
            ) : topStories.length === 0 ? (
              <p className="px-5 py-6 font-body text-sm text-muted-foreground">No stories published in the last 7 days.</p>
            ) : (
              <ol className="divide-y divide-border">
                {topStories.map((a, i) => (
                  <li key={a.id}>
                    <Link to={`/admin/articles/edit/${a.id}`} className="group flex items-start gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                      <span className="w-5 flex-shrink-0 font-heading text-lg font-bold leading-6 text-muted-foreground/50">{i + 1}</span>
                      <span className="min-w-0 flex-1 font-body text-sm font-medium leading-snug text-foreground line-clamp-2 group-hover:text-primary">{a.title}</span>
                      <span className="flex flex-shrink-0 items-center gap-1 font-body text-xs font-semibold tabular-nums text-muted-foreground">
                        <Eye className="h-3 w-3" />{compactNumber(a.view_count || 0)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>
    </AdminPage>
  );
};

export default AdminDashboard;
