import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { fetchGoogleNewsPlacements, type CoveragePlacement } from "@/lib/googleNewsTracker";

const SURFACES: { key: keyof CoveragePlacement["surfaces"]; name: string; where: string }[] = [
  { key: "googleNews", name: "Google News", where: "news.google.com and the Google News app" },
  { key: "newsTab", name: "News tab", where: "the News tab in Google Search" },
  { key: "search", name: "Google Search", where: "regular Google results, including Top stories" },
];

// Google's reporting days are plain calendar dates, so format them without shifting time zones.
const day = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

const astTime = (iso: string) =>
  `${new Date(iso).toLocaleString("en-US", { timeZone: "America/Dominica", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true })} AST`;

const MESSAGES: Record<string, string> = {
  not_connected: "Google Search Console is not connected to this site, so placements can't be checked.",
  no_property: "The connected Google account has no verified Search Console property for www.dominicanews.dm.",
  property_choice_needed: "More than one Search Console property covers this site, so the tracker can't tell which one to read.",
};

const AdminGoogleNewsPage = () => {
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["google-news-tracker"],
    queryFn: fetchGoogleNewsPlacements,
    staleTime: 2 * 60 * 1000,
    retry: false,
  });

  const completeThrough = data?.firstIncompleteDate
    ? new Date(Date.parse(`${data.firstIncompleteDate}T00:00:00Z`) - 86400000).toISOString().slice(0, 10)
    : null;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 font-body">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-foreground">Google News Tracker</h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Shows where Google itself reports your published live coverage being shown to readers over the last 14 days.
          </p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted disabled:opacity-60 transition-colors"
        >
          {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Check again
        </button>
      </header>

      {isLoading && (
        <div className="flex items-center gap-2 text-muted-foreground" role="status">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking Google…
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 flex gap-3 text-sm" role="alert">
          <AlertTriangle className="h-5 w-5 text-destructive shrink-0" />
          <p>Couldn't check Google: {(error as Error).message}</p>
        </div>
      )}

      {data && data.status !== "ok" && (
        <div className="rounded-2xl border border-border bg-card p-4 flex gap-3 text-sm" role="alert">
          <AlertTriangle className="h-5 w-5 text-accent shrink-0" />
          <p>{MESSAGES[data.status]}</p>
        </div>
      )}

      {data?.status === "ok" && (
        <>
          <div className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground space-y-1">
            {data.checkedAt && <p>Last checked {astTime(data.checkedAt)}.</p>}
            <p>
              Google reports this with a delay, so a new appearance shows up here later than it does on Google.
              {completeThrough && ` Its figures are complete up to ${day(completeThrough)}; later days are still filling in.`}
            </p>
            <p>Days are Google's own reporting days (Pacific time).</p>
          </div>

          {data.coverage?.length === 0 && (
            <p className="text-sm text-muted-foreground">No published live coverage yet.</p>
          )}

          <ul className="space-y-4">
            {data.coverage?.map((item) => (
              <li key={item.slug} className="rounded-2xl border border-border bg-card p-5" data-testid={`placement-${item.slug}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-semibold text-foreground">{item.title}</h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      {item.is_live ? "Live now" : "Ended"}
                      {item.published_at && ` · Published ${astTime(item.published_at)}`}
                    </p>
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary hover:underline shrink-0"
                  >
                    View page <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
                <dl className="mt-4 grid gap-3 md:grid-cols-3">
                  {SURFACES.map(({ key, name, where }) => {
                    const placement = item.surfaces[key];
                    return (
                      <div key={key} className="rounded-xl border border-border bg-background p-3">
                        <dt className="text-sm font-semibold text-foreground">{name}</dt>
                        <dd className="mt-1 text-sm">
                          {placement.seen ? (
                            <span className="inline-flex items-start gap-1.5 text-primary">
                              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
                              <span>
                                Appeared: first reported {day(placement.firstSeen!)}
                                {placement.lastSeen !== placement.firstSeen && `, most recently ${day(placement.lastSeen!)}`}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-start gap-1.5 text-muted-foreground">
                              <Clock className="h-4 w-4 mt-0.5 shrink-0" />
                              <span>Not reported by Google yet</span>
                            </span>
                          )}
                          <span className="block text-xs text-muted-foreground mt-1">{where}</span>
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

export default AdminGoogleNewsPage;
