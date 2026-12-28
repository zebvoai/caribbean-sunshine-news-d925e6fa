import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mongoApi, MongoArticle } from "@/lib/mongoApi";
import { formatAdminDate } from "@/lib/adminFormat";
import { toast } from "sonner";
import {
  Calendar,
  Clock,
  PlusCircle,
  Search,
  Edit,
  Trash2,
  Eye,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { cn } from "@/lib/utils";


const NextCheckIndicator = () => {
  const [secsLeft, setSecsLeft] = useState(() => 60 - new Date().getSeconds());

  useEffect(() => {
    const id = setInterval(() => {
      setSecsLeft(60 - new Date().getSeconds());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex items-center gap-1.5 text-sm text-muted-foreground border-l border-border pl-4">
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary/60" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
      </span>
      <span>Next auto-publish check in <span className="font-semibold text-foreground">{secsLeft}s</span></span>
    </div>
  );
};

const AdminSchedulePage = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<MongoArticle | null>(null);
  const [publishTarget, setPublishTarget] = useState<MongoArticle | null>(null);


  // ─── List data ──────────────────────────────────────────────────────
  const { data: articles = [], isLoading } = useQuery({
    queryKey: ["admin-scheduled-articles"],
    queryFn: () => mongoApi.getArticles({ status: "scheduled", limit: 100 }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => mongoApi.deleteArticle(id),
    onSuccess: () => {
      toast.success("Moved to Recycle Bin");
      qc.invalidateQueries({ queryKey: ["admin-scheduled-articles"] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to delete"),
  });

  const publishNowMutation = useMutation({
    mutationFn: (id: string) =>
      mongoApi.updateArticle(id, {
        publication_status: "published",
        published_at: new Date().toISOString(),
        scheduled_for: null,
      }),
    onSuccess: () => {
      toast.success("Article published now!");
      qc.invalidateQueries({ queryKey: ["admin-scheduled-articles"] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to publish"),
  });

  const filtered = articles.filter((a) =>
    a.title.toLowerCase().includes(search.toLowerCase())
  );

  // Sort by scheduled date ascending
  const sorted = [...filtered].sort((a, b) => {
    const dateA = a.scheduled_for ? new Date(a.scheduled_for).getTime() : 0;
    const dateB = b.scheduled_for ? new Date(b.scheduled_for).getTime() : 0;
    return dateA - dateB;
  });


  const handleDelete = (article: MongoArticle) => {
    deleteMutation.mutate(article.id);
    setDeleteTarget(null);
  };

  const handlePublishNow = (article: MongoArticle) => {
    publishNowMutation.mutate(article.id);
    setPublishTarget(null);
  };

  const getTimeUntil = (dateStr: string) => {
    const diff = new Date(dateStr).getTime() - Date.now();
    if (diff <= 0) return "Publishing soon...";
    const hours = Math.floor(diff / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    if (hours > 24) {
      const days = Math.floor(hours / 24);
      return `in ${days}d ${hours % 24}h`;
    }
    if (hours > 0) return `in ${hours}h ${mins}m`;
    return `in ${mins}m`;
  };


  // ─── List view ──────────────────────────────────────────────────────
  return (
    <div className="admin-page">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="admin-title flex items-center gap-2.5">
            <Calendar className="h-5 w-5 text-primary" />
            Schedule
          </h1>
          <p className="admin-subtitle">
            Stories queued to publish automatically at the time you choose.
          </p>
        </div>
        <Button onClick={() => navigate("/admin/articles/create?schedule=1")} className="gap-2">
          <PlusCircle className="h-4 w-4" /> Schedule New Article
        </Button>
      </div>

      {/* Stats + Next check indicator */}
      <div className="flex flex-wrap items-center gap-4 mb-5">
        <div className="flex items-center gap-1.5 text-sm">
          <Clock className="h-4 w-4 text-primary" />
          <span className="font-semibold text-foreground">{articles.length}</span>
          <span className="text-muted-foreground">Scheduled</span>
        </div>
        <NextCheckIndicator />
      </div>

      {/* Search */}
      <div className="relative max-w-sm mb-5">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search scheduled posts..." className="pl-9" />
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="rounded-xl border border-border p-5 bg-card animate-pulse h-28" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className="text-center py-20 border border-dashed border-border rounded-lg">
          <Calendar className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground text-sm mb-2">No scheduled articles.</p>
          <button onClick={() => navigate("/admin/articles/create?schedule=1")} className="text-primary hover:underline text-sm">
            Schedule your first article →
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((article) => {
            const isPast = article.scheduled_for ? new Date(article.scheduled_for).getTime() <= Date.now() : false;
            return (
              <div
                key={article.id}
                className={cn(
                  "border rounded-xl p-5 bg-card transition-colors",
                  isPast ? "border-primary/40 bg-primary/5" : "border-border hover:border-primary/30"
                )}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h3 className="font-heading font-bold text-base text-foreground leading-snug">
                        {article.title}
                      </h3>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary">
                        <Clock className="h-3 w-3" />
                        SCHEDULED
                      </span>
                      {isPast && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary text-primary-foreground animate-pulse">
                          Publishing soon...
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground font-body mt-1">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatAdminDate(article.scheduled_for)}
                      </span>
                      {article.scheduled_for && !isPast && (
                        <span className="text-primary font-semibold">
                          {getTimeUntil(article.scheduled_for)}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Eye className="h-3 w-3" />
                        {article.view_count} views
                      </span>
                    </div>

                    {article.excerpt && (
                      <p className="text-sm text-muted-foreground font-body line-clamp-1 mt-1.5">
                        {article.excerpt}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0 self-end sm:self-start">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPublishTarget(article)}
                      disabled={publishNowMutation.isPending}
                      className="gap-1.5 text-xs"
                    >
                      <Send className="h-3.5 w-3.5" /> Publish Now
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/admin/articles/edit/${article.id}`)}
                      className="gap-1.5 text-xs"
                    >
                      <Edit className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <button
                      onClick={() => setDeleteTarget(article)}
                      className="p-2 hover:bg-destructive/10 rounded-lg transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete scheduled article?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleteTarget?.title}" will move to the Recycle Bin and will not be published. You can restore it from there.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteTarget && handleDelete(deleteTarget)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Publish Now Confirmation */}
      <AlertDialog open={!!publishTarget} onOpenChange={(open) => { if (!open) setPublishTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish immediately?</AlertDialogTitle>
            <AlertDialogDescription>
              This will publish "{publishTarget?.title}" right now instead of at the scheduled time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => publishTarget && handlePublishNow(publishTarget)}>
              Publish Now
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminSchedulePage;
