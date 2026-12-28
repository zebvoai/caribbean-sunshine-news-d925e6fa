import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SeoGenerationError, withCmsSession } from "@/lib/seoGenerator";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Play, RefreshCw, CheckCircle2, AlertTriangle, ImageIcon } from "lucide-react";

interface BackupJob {
  id: string;
  status: "queued" | "running" | "completed" | "failed";
  total: number;
  processed: number;
  succeeded: number;
  skipped: number;
  failed: number;
  current_item: string | null;
  errors: { at: string; msg: string }[];
  started_at: string;
  updated_at: string;
  finished_at: string | null;
}

async function callBackup(action: "status" | "preview" | "start") {
  // The server session is renewed automatically when it is missing or has expired.
  return withCmsSession(async (token) => {
    const { data, error } = await supabase.functions.invoke("backup-images-job", {
      body: { action },
      headers: { "x-cms-ai-token": token },
    });
    if (error) {
      const context = (error as any).context;
      const detail = await context?.json?.().catch(() => null);
      throw new SeoGenerationError(
        detail?.error || "Image Backup could not be reached. Try Refresh in a moment.",
        context?.status === 401 ? "auth_required" : undefined,
      );
    }
    return data;
  });
}

const AdminBackupPage = () => {
  const [starting, setStarting] = useState(false);

  // Progress is only re-checked while a backup is actually running.
  const status = useQuery({
    queryKey: ["admin-backup-status"],
    queryFn: () => callBackup("status"),
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: (query) => (query.state.data?.job?.status === "running" ? 2500 : false),
  });
  const pending = useQuery({
    queryKey: ["admin-backup-pending"],
    queryFn: () => callBackup("preview") as Promise<{ pendingCount: number; sample: any[] }>,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const job: BackupJob | null = status.data?.job ?? null;
  const backedUpCount: number = status.data?.backedUpCount ?? 0;
  const preview = pending.data ?? null;
  const loading = status.isLoading;
  const problem = (status.error || pending.error) as Error | null;
  const fetchStatus = () => status.refetch();
  const fetchPreview = () => pending.refetch();

  const startBackup = async () => {
    setStarting(true);
    try {
      const data = await callBackup("start");
      toast.success(`Backup started — ${data?.total ?? 0} images queued`);
      await fetchStatus();
    } catch (err: any) {
      toast.error(err.message || "Failed to start backup");
    } finally {
      setStarting(false);
    }
  };

  const pct = job && job.total > 0 ? Math.round((job.processed / job.total) * 100) : 0;
  const isRunning = job?.status === "running";

  return (
    <div className="admin-page space-y-6">
      <header>
        <h1 className="admin-title">Image Backup</h1>
        <p className="admin-subtitle">
          Mirrors every article cover, body image, and author avatar to backup storage, so photos stay available. It keeps running after you close this page.
        </p>
      </header>

      {problem && (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>{problem.message}</span>
        </div>
      )}

      {/* Stats cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">Total mirrored</div>
          <div className="text-2xl font-bold text-foreground mt-1">{status.data ? backedUpCount : "—"}</div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">Pending</div>
          <div className="text-2xl font-bold text-foreground mt-1">{preview?.pendingCount ?? "—"}</div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">Job status</div>
          <div className="text-2xl font-bold text-foreground mt-1 capitalize">{job?.status ?? "idle"}</div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">Failures</div>
          <div className="text-2xl font-bold text-foreground mt-1">{job?.failed ?? 0}</div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-3">
        <button
          onClick={startBackup}
          disabled={starting || isRunning}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground font-medium hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
        >
          {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {isRunning ? "Running…" : "Start backfill"}
        </button>
        <button
          onClick={() => { fetchStatus(); fetchPreview(); }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted transition-colors"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {/* Progress */}
      {job && (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">
              {job.status === "completed" && <CheckCircle2 className="inline h-5 w-5 text-primary mr-2" />}
              {job.status === "failed" && <AlertTriangle className="inline h-5 w-5 text-destructive mr-2" />}
              Job {job.id.slice(0, 8)}
            </h2>
            <span className="text-sm text-muted-foreground">
              Started {new Date(job.started_at).toLocaleString()}
            </span>
          </div>

          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="font-medium">{job.processed} / {job.total}</span>
              <span className="text-muted-foreground">{pct}%</span>
            </div>
            <div className="h-3 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-sm">
            <div className="rounded-lg bg-muted/50 p-3">
              <div className="text-xs text-muted-foreground">Succeeded</div>
              <div className="text-lg font-semibold text-foreground">{job.succeeded}</div>
            </div>
            <div className="rounded-lg bg-muted/50 p-3">
              <div className="text-xs text-muted-foreground">Skipped</div>
              <div className="text-lg font-semibold text-foreground">{job.skipped}</div>
            </div>
            <div className="rounded-lg bg-muted/50 p-3">
              <div className="text-xs text-muted-foreground">Failed</div>
              <div className="text-lg font-semibold text-destructive">{job.failed}</div>
            </div>
          </div>

          {job.current_item && isRunning && (
            <div className="text-xs text-muted-foreground truncate">
              <Loader2 className="inline h-3 w-3 animate-spin mr-1" />
              Processing: <span className="font-mono">{job.current_item}</span>
            </div>
          )}

          {job.errors && job.errors.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-destructive font-medium">
                {job.errors.length} error{job.errors.length === 1 ? "" : "s"}
              </summary>
              <ul className="mt-2 space-y-1 max-h-60 overflow-y-auto">
                {job.errors.map((e, i) => (
                  <li key={i} className="text-xs font-mono text-muted-foreground border-l-2 border-destructive/40 pl-2">
                    <span className="text-muted-foreground/70">{new Date(e.at).toLocaleTimeString()}</span> {e.msg}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {/* Pending preview */}
      {preview && preview.sample.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-display text-lg font-semibold mb-3 flex items-center gap-2">
            <ImageIcon className="h-5 w-5" /> Sample of pending images
          </h2>
          <ul className="space-y-1 text-xs font-mono">
            {preview.sample.map((p: any, i: number) => (
              <li key={i} className="truncate text-muted-foreground">
                <span className="inline-block w-28 text-foreground/70">{p.context}</span> {p.url}
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading && !job && (
        <div className="text-center py-12">
          <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
        </div>
      )}
    </div>
  );
};

export default AdminBackupPage;
