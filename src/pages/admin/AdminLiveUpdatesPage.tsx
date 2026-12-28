import { getLivePhotos, type LivePhoto } from "../../../supabase/functions/_shared/livePhotos";
import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mongoApi, MongoLiveUpdate, CreateLiveUpdatePayload, LiveBlogEntry } from "@/lib/mongoApi";
import { parseLines, parseNames } from "@/lib/liveEntry";
import { toast } from "sonner";
import {
  Radio, PlusCircle, Search, Edit, Trash2, Eye, ArrowLeft, Save, Send, X,
  ChevronDown, ChevronUp, Pin, Clock, MessageSquarePlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import RichTextEditor from "@/components/admin/RichTextEditor";
import ImageUploader from "@/components/admin/ImageUploader";
import LiveAuthorPicker from "@/components/admin/LiveAuthorPicker";
import ArticlePreviews from "@/components/admin/ArticlePreviews";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type View = "list" | "create" | "edit";
type EntryLabel = "none" | "breaking" | "developing";

const selectClass =
  "h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const AdminLiveUpdatesPage = () => {
  const qc = useQueryClient();
  const [view, setView] = useState<View>("list");
  const [editId, setEditId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<MongoLiveUpdate | null>(null);

  // ─── Form state ─────────────────────────────────────────────────────
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [summary, setSummary] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [coverAlt, setCoverAlt] = useState("");
  const [coverCaption, setCoverCaption] = useState("");
  const [keyPointsText, setKeyPointsText] = useState("");
  const [authorsText, setAuthorsText] = useState("");
  const [isLive, setIsLive] = useState(true);
  const [saving, setSaving] = useState(false);

  // ─── Entry posting state ────────────────────────────────────────────
  const [entryContent, setEntryContent] = useState("");
  const [entryPhotos, setEntryPhotos] = useState<(LivePhoto & { key: string })[]>([]);
  const updatePhoto = (key: string, patch: Partial<LivePhoto>) => setEntryPhotos((photos) => photos.map((photo) => photo.key === key ? { ...photo, ...patch } : photo));
  const [entryTitle, setEntryTitle] = useState("");
  const [entryLabel, setEntryLabel] = useState<EntryLabel>("none");
  const [entryAuthorIds, setEntryAuthorIds] = useState<string[]>([]);
  const [postingEntry, setPostingEntry] = useState(false);
  // Remounts the entry editor after posting so its text box starts empty again
  const [entryEditorKey, setEntryEditorKey] = useState(0);
  const [entries, setEntries] = useState<LiveBlogEntry[]>([]);

  const resetForm = () => {
    setTitle(""); setSlug(""); setExcerpt(""); setSummary("");
    setCoverUrl(""); setCoverAlt(""); setIsLive(true);
    setCoverCaption(""); setKeyPointsText(""); setAuthorsText("");
    setEntryContent(""); setEntryPhotos([]);
    setEntryTitle(""); setEntryLabel("none"); setEntryAuthorIds([]);
    setEntries([]);
  };

  // ─── Queries ────────────────────────────────────────────────────────
  const { data: updates = [], isLoading } = useQuery({
    queryKey: ["admin-live-updates"],
    queryFn: () => mongoApi.getLiveUpdates(),
  });

  const { data: authors = [], isLoading: authorsLoading } = useQuery({
    queryKey: ["admin-authors"],
    queryFn: () => mongoApi.getAuthors(),
    enabled: view !== "list",
  });
  const activeAuthors = authors.filter((author) => author.is_active !== false);

  const toggleLiveMutation = useMutation({
    mutationFn: ({ id, is_live }: { id: string; is_live: boolean }) =>
      mongoApi.updateLiveUpdate(id, { is_live }),
    onSuccess: () => {
      toast.success("Live status updated");
      qc.invalidateQueries({ queryKey: ["admin-live-updates"] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to update"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => mongoApi.deleteLiveUpdate(id),
    onSuccess: () => {
      toast.success("Live update deleted");
      qc.invalidateQueries({ queryKey: ["admin-live-updates"] });
      setDeleteTarget(null);
    },
    onError: (e: any) => toast.error(e.message || "Failed to delete"),
  });

  // ─── Handlers ───────────────────────────────────────────────────────
  const openCreate = () => { resetForm(); setView("create"); };

  const openEdit = async (id: string) => {
    try {
      const item = await mongoApi.getLiveUpdateById(id);
      setEditId(id);
      setTitle(item.title);
      setSlug(item.slug);
      setExcerpt(item.excerpt || "");
      setSummary(item.summary || "");
      setCoverUrl(item.cover_image_url || "");
      setCoverAlt(item.cover_image_alt || "");
      setCoverCaption(item.cover_caption || "");
      setKeyPointsText((item.key_points || []).join("\n"));
      setAuthorsText((item.authors || []).join(", "));
      setIsLive(item.is_live);
      setEntries(item.entries || []);
      setView("edit");
    } catch {
      toast.error("Failed to load live update");
    }
  };

  const handleSave = async () => {
    if (!title.trim()) { toast.error("Title is required"); return; }
    setSaving(true);
    try {
      const payload: CreateLiveUpdatePayload = {
        title: title.trim(),
        slug: slug.trim() || title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        excerpt: excerpt.trim(),
        summary: summary.trim(),
        cover_image_url: coverUrl || null,
        cover_image_alt: coverAlt || null,
        cover_caption: coverCaption.trim() || null,
        key_points: parseLines(keyPointsText),
        authors: parseNames(authorsText),
        is_live: isLive,
        publication_status: "published",
      };

      if (view === "edit" && editId) {
        await mongoApi.updateLiveUpdate(editId, payload);
        toast.success("Live update saved");
      } else {
        const { id } = await mongoApi.createLiveUpdate(payload);
        setEditId(id);
        setView("edit");
        toast.success("Live update created — start posting entries!");
      }
      qc.invalidateQueries({ queryKey: ["admin-live-updates"] });
    } catch (e: any) {
      toast.error(e.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  // While a Facebook post is still being sent, refresh the timeline so its outcome appears.
  const sendingToFacebook = entries.some((e) => (e.facebook_post?.status === "sending" || e.twitter_post?.status === "sending") && Date.now() - new Date(e.created_at).getTime() < 3 * 60_000);
  useEffect(() => {
    if (!editId || !sendingToFacebook) return;
    const timer = setInterval(async () => {
      try {
        const item = await mongoApi.getLiveUpdateById(editId);
        const fresh = new Map((item.entries || []).map((e) => [e.id, { facebook_post: e.facebook_post, twitter_post: e.twitter_post }]));
        setEntries((prev) => prev.map((e) => (fresh.has(e.id) ? { ...e, ...fresh.get(e.id) } : e)));
      } catch { /* try again on the next tick */ }
    }, 8000);
    return () => clearInterval(timer);
  }, [editId, sendingToFacebook]);

  const handlePostEntry = async () => {
    if (!editId) return;
    if (!entryContent.trim() || entryContent === "<p></p>") {
      toast.error("Entry content is required");
      return;
    }
    setPostingEntry(true);
    try {
      const result = await mongoApi.addLiveEntry(editId, {
        content: entryContent,
        images: entryPhotos.filter((photo) => photo.url).map(({ url, alt, caption }) => ({ url, alt, caption })),
        title: entryTitle.trim() || null,
        label: entryLabel === "none" ? null : entryLabel,
        author_ids: entryAuthorIds,
      });
      setEntries((prev) => [result.entry, ...prev]);
      setEntryContent("");
      setEntryEditorKey((k) => k + 1);
      setEntryTitle("");
      setEntryLabel("none");
      setEntryAuthorIds([]);
      setEntryPhotos([]);

      toast.success("Entry posted!");
    } catch (e: any) {
      toast.error(e.message || "Failed to post entry");
    } finally {
      setPostingEntry(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (!editId) return;
    try {
      await mongoApi.deleteLiveEntry(editId, entryId);
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      toast.success("Entry deleted");
    } catch (e: any) {
      toast.error(e.message || "Failed to delete entry");
    }
  };

  const handlePinEntry = async (entryId: string, pinned: boolean) => {
    if (!editId) return;
    try {
      await mongoApi.updateLiveEntry(editId, entryId, { is_pinned: pinned });
      setEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, is_pinned: pinned } : e))
      );
      toast.success(pinned ? "Entry pinned" : "Entry unpinned");
    } catch (e: any) {
      toast.error(e.message || "Failed to update entry");
    }
  };

  const handleLabelEntry = async (entryId: string, value: EntryLabel) => {
    if (!editId) return;
    const label = value === "none" ? null : value;
    try {
      await mongoApi.updateLiveEntry(editId, entryId, { label });
      setEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, label } : e)));
      toast.success(label ? `Marked as ${label}` : "Badge removed");
    } catch (e: any) {
      toast.error(e.message || "Failed to update entry");
    }
  };

  const filtered = updates.filter((u) =>
    u.title.toLowerCase().includes(search.toLowerCase())
  );
  const liveCount = updates.filter((u) => u.is_live).length;
  const endedCount = updates.filter((u) => !u.is_live).length;

  // ─── Editor view ────────────────────────────────────────────────────
  if (view === "create" || view === "edit") {
    return (
      <div className="admin-page">
        <div className="sticky top-0 z-20 -mx-2 mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border bg-background/95 px-2 py-4 backdrop-blur-xl">
          <div>
            <button onClick={() => { setView("list"); resetForm(); }} className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3.5 w-3.5" />Back to Live Updates</button>
            <h1 className="admin-title">{view === "edit" ? "Edit Live Blog" : "Create Live Blog"}</h1>
            <p className="admin-subtitle">Set the scene. Keep readers informed as the story develops.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => { setView("list"); resetForm(); }}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving} className="gap-2"><Save className="h-4 w-4" />{saving ? "Saving..." : view === "edit" ? "Save Settings" : "Create & Start Posting"}</Button>
          </div>
        </div>
        <div className="space-y-6">
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
            <div className="min-w-0 space-y-6">
              <section className="space-y-5 rounded-2xl border border-border bg-card p-6">
                <div><h2 className="flex items-center gap-2 text-lg font-heading font-bold"><Radio className="h-5 w-5 text-primary" />Coverage details</h2><p className="mt-1 text-xs text-muted-foreground">Give readers a clear headline and a quick overview.</p></div>
                <div><Label htmlFor="live-blog-title" className="mb-1.5">Title *</Label><Input id="live-blog-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Live blog title — e.g. Hurricane Maria Updates" className="h-12 text-base font-semibold" /></div>
                <div><Label htmlFor="live-blog-slug" className="mb-1.5">Slug</Label><Input id="live-blog-slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="auto-generated-from-title" className="font-mono text-xs" /><p className="mt-1.5 break-all text-xs text-muted-foreground">/live/{slug || "your-coverage-slug"} · Generated from your title if left empty.</p></div>
                <div><Label htmlFor="live-blog-excerpt" className="mb-1.5">Excerpt / Summary Line</Label><Textarea id="live-blog-excerpt" value={excerpt} onChange={(e) => setExcerpt(e.target.value)} placeholder="Brief description shown on homepage..." rows={3} /><p className="mt-1.5 text-xs text-muted-foreground">The short introduction readers see before opening your coverage.</p></div>
                <div><Label htmlFor="live-key-points" className="mb-1.5">What you need to know</Label><Textarea id="live-key-points" value={keyPointsText} onChange={(e) => setKeyPointsText(e.target.value)} rows={5} placeholder={"One key point per line\nRoads into Roseau are closed until 6 PM\nThe Prime Minister speaks at 4 PM"} /><p className="mt-1.5 text-xs text-muted-foreground">One point per line, up to 8. Shown as bullet points under the headline.</p></div>
              </section>
              <section className="space-y-5 rounded-2xl border border-border bg-card p-6">
                <div><h2 className="text-lg font-heading font-bold">Cover & credits</h2><p className="mt-1 text-xs text-muted-foreground">Choose a strong photo and credit the people covering the story.</p></div>
                <div><Label className="mb-1.5">Cover Image</Label><ImageUploader imageUrl={coverUrl} imageAlt={coverAlt} onImageUrlChange={setCoverUrl} onImageAltChange={setCoverAlt} /></div>
                <div><Label htmlFor="live-cover-caption" className="mb-1.5">Cover photo caption</Label><Input id="live-cover-caption" value={coverCaption} onChange={(e) => setCoverCaption(e.target.value)} maxLength={300} placeholder="Shown under the cover photo — e.g. Crowds gather in Roseau. Photo: Dominica News" /></div>
                <div><Label htmlFor="live-authors" className="mb-1.5">Reporters</Label><Input id="live-authors" value={authorsText} onChange={(e) => setAuthorsText(e.target.value)} placeholder="Names separated by commas — e.g. Jane Doe, John Smith" /><p className="mt-1.5 text-xs text-muted-foreground">Shown under the headline. Leave empty to show “Dominica News”.</p></div>
              </section>
            </div>
            <aside className="space-y-5">
              <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
                <h2 className="text-base font-heading font-bold">Coverage status</h2>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-4"><div><p className={`text-sm font-semibold ${isLive ? "text-destructive" : "text-muted-foreground"}`}>{isLive ? "Currently LIVE" : "Ended"}</p><p className="mt-1 text-xs text-muted-foreground">{isLive ? "Live badge and automatic updates for readers." : "Recap and timeline remain available."}</p></div><Switch aria-label="Currently live" checked={isLive} onCheckedChange={setIsLive} /></div>
                <p className="text-xs leading-relaxed text-muted-foreground">{view === "create" ? "Create your coverage first, then add updates to the timeline on the next screen." : "Save settings to apply changes. Use the timeline below to post updates."}</p>
              </section>
              <section className="space-y-4 rounded-2xl border border-border bg-card p-5"><h2 className="text-base font-heading font-bold">Search & Social Previews</h2><ArticlePreviews title={title} excerpt={excerpt} slug={slug} image={coverUrl} live /></section>
            </aside>
          </div>

          {/* Summary / Recap (shown when ended) */}
          {view === "edit" && (
            <div className="bg-card border border-border rounded-xl p-6 space-y-4">
              <h3 className="text-base font-heading font-bold text-foreground">
                Summary / Recap
                <span className="text-xs text-muted-foreground font-normal ml-2">
                  (Shown at top when blog has ended)
                </span>
              </h3>
              <RichTextEditor value={summary} onChange={setSummary} />
            </div>
          )}

          {/* Post new entry */}
          {view === "edit" && editId && (
            <div className="bg-card border border-destructive/30 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-heading font-bold text-foreground flex items-center gap-2">
                <MessageSquarePlus className="h-5 w-5 text-destructive" />
                Post New Update
              </h3>
              <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                <div>
                  <Label htmlFor="entry-title" className="mb-1.5">Headline</Label>
                  <Input id="entry-title" value={entryTitle} onChange={(e) => setEntryTitle(e.target.value)} maxLength={200} placeholder="Short headline for this update" />
                </div>
                <div>
                  <Label htmlFor="entry-label" className="mb-1.5 block">Badge</Label>
                  <select id="entry-label" value={entryLabel} onChange={(e) => setEntryLabel(e.target.value as EntryLabel)} className={`${selectClass} w-full sm:w-44`}>
                    <option value="none">No badge</option>
                    <option value="breaking">Breaking</option>
                    <option value="developing">Developing</option>
                  </select>
                </div>
              </div>
              <RichTextEditor key={entryEditorKey} value={entryContent} onChange={setEntryContent} />

              <div className="space-y-4">
                {entryPhotos.map((photo, index) => (
                  <section key={photo.key} aria-label={`Photo ${index + 1}`} className="rounded-lg border border-border p-4 space-y-3">
                    <h4 className="font-semibold">Photo {index + 1}</h4>
                    <ImageUploader imageUrl={photo.url} imageAlt={photo.alt || ""}
                      onImageUrlChange={(url) => updatePhoto(photo.key, { url })}
                      onImageAltChange={(alt) => updatePhoto(photo.key, { alt })} />
                    <div>
                      <Label htmlFor={`caption-${photo.key}`}>Photo caption</Label>
                      <Input id={`caption-${photo.key}`} value={photo.caption || ""} maxLength={300}
                        onChange={(e) => updatePhoto(photo.key, { caption: e.target.value })} placeholder="Shown under this photo" />
                    </div>
                    <Button type="button" variant="ghost" disabled={postingEntry}
                      onClick={() => setEntryPhotos((photos) => photos.filter((item) => item.key !== photo.key))}>
                      Remove photo {index + 1}
                    </Button>
                  </section>
                ))}
                <Button type="button" variant="outline" disabled={postingEntry}
                  onClick={() => setEntryPhotos((photos) => [...photos, { key: crypto.randomUUID(), url: "", alt: "", caption: "" }])}>
                  {entryPhotos.length ? "Add another photo" : "Add photos to this update"}
                </Button>
              </div>

              <div>
                <Label htmlFor="entry-authors" className="mb-1.5 block">Posted by</Label>
                <LiveAuthorPicker
                  id="entry-authors"
                  authors={activeAuthors}
                  selectedIds={entryAuthorIds}
                  onChange={setEntryAuthorIds}
                  disabled={postingEntry}
                  isLoading={authorsLoading}
                />
                <p className="mt-1 text-xs text-muted-foreground">Choose up to 6 author profiles. Their names will appear on this update.</p>
              </div>

              <Button
                onClick={handlePostEntry}
                disabled={postingEntry}
                className="gap-2 bg-destructive hover:bg-destructive/90"
              >
                <Send className="h-4 w-4" />
                {postingEntry ? "Posting..." : "Post Entry"}
              </Button>
            </div>
          )}

          {/* Entries timeline */}
          {view === "edit" && entries.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-base font-heading font-bold text-foreground flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                Timeline ({entries.length} entries)
              </h3>
              <div className="relative border-l-2 border-destructive/20 ml-3 space-y-0">
                {entries.map((entry) => (
                  <div key={entry.id} className="relative pl-6 pb-6">
                    {/* Dot */}
                    <div className={`absolute -left-[7px] top-1 w-3 h-3 rounded-full border-2 border-background ${
                      entry.is_pinned ? "bg-primary" : "bg-destructive/60"
                    }`} />

                    <div className="bg-card border border-border rounded-lg p-4">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">
                            {new Date(entry.created_at).toLocaleTimeString("en-US", {
                              hour: "2-digit", minute: "2-digit",
                            })}
                          </span>
                          <span>
                            {new Date(entry.created_at).toLocaleDateString("en-US", {
                              month: "short", day: "numeric",
                            })}
                          </span>
                          {entry.is_pinned && (
                            <span className="inline-flex items-center gap-1 text-primary font-semibold">
                              <Pin className="h-3 w-3" /> Pinned
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <select
                            aria-label="Badge"
                            value={entry.label || "none"}
                            onChange={(e) => handleLabelEntry(entry.id, e.target.value as EntryLabel)}
                            className={`${selectClass} h-8 px-2 text-xs`}
                          >
                            <option value="none">No badge</option>
                            <option value="breaking">Breaking</option>
                            <option value="developing">Developing</option>
                          </select>
                          <button
                            onClick={() => handlePinEntry(entry.id, !entry.is_pinned)}
                            className="p-1.5 hover:bg-muted rounded transition-colors"
                            title={entry.is_pinned ? "Unpin" : "Pin to top"}
                          >
                            <Pin className={`h-3.5 w-3.5 ${entry.is_pinned ? "text-primary" : "text-muted-foreground"}`} />
                          </button>
                          <button
                            onClick={() => handleDeleteEntry(entry.id)}
                            className="p-1.5 hover:bg-destructive/10 rounded transition-colors"
                            title="Delete entry"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </button>
                        </div>
                      </div>

                      {entry.title && (
                        <p className="mb-2 font-heading text-base font-bold text-foreground">{entry.title}</p>
                      )}

                      <div className="grid grid-cols-2 gap-3 mb-3">
                        {getLivePhotos(entry).map((photo, index) => (
                          <figure key={`${photo.url}-${index}`}>
                            <img src={photo.url} alt={photo.alt || ""} className="mx-auto max-h-48 max-w-full object-contain rounded-lg" />
                            {photo.caption && <figcaption className="text-xs text-muted-foreground mt-1">{photo.caption}</figcaption>}
                          </figure>
                        ))}
                      </div>

                      <div
                        className="prose prose-sm max-w-none text-foreground font-body"
                        dangerouslySetInnerHTML={{ __html: entry.content }}
                      />
                      {entry.author_name && (
                        <p className="mt-2 text-xs text-muted-foreground">Posted by {entry.author_name}</p>
                      )}
                      {entry.twitter_post && (
                        <p className="mt-2 text-xs text-muted-foreground" data-testid="x-status">
                          {entry.twitter_post.status === "sending" && "Sending to X…"}
                          {entry.twitter_post.status === "unconfirmed" && "Sent to X; not confirmed yet. Check @Dominicanewsdm."}
                          {entry.twitter_post.status === "posted" && (entry.twitter_post.url
                            ? <a href={entry.twitter_post.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">Posted to X</a> : "Posted to X")}
                          {entry.twitter_post.status === "failed" && <span className="text-destructive">X post failed: {entry.twitter_post.error || "Please try again"}</span>}
                        </p>
                      )}
                      {entry.facebook_post && (
                        <p className="mt-2 text-xs text-muted-foreground" data-testid="facebook-status">
                          {entry.facebook_post.status === "sending" && (Date.now() - new Date(entry.created_at).getTime() < 3 * 60_000
                            ? "Sending to Facebook…"
                            : "Not confirmed. Check the Facebook page")}
                          {entry.facebook_post.status === "unconfirmed" && "Sent to Facebook; not confirmed yet"}
                          {entry.facebook_post.status === "posted" && (entry.facebook_post.url
                            ? <a href={entry.facebook_post.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">Posted to Facebook</a>
                            : "Posted to Facebook")}
                          {entry.facebook_post.status === "failed" && (
                            <span className="text-destructive">Facebook post failed{entry.facebook_post.error ? `: ${entry.facebook_post.error}` : ""}</span>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ─── List view ──────────────────────────────────────────────────────
  return (
    <div className="admin-page">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="admin-title flex items-center gap-2.5">
            <Radio className="h-5 w-5 text-destructive" />
            Live Updates
          </h1>
          <p className="admin-subtitle">
            Run live coverage and post updates as a story develops.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <PlusCircle className="h-4 w-4" /> Create Live Blog
        </Button>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 mb-5">
        <div className="flex items-center gap-1.5 text-sm">
          <span className="w-2.5 h-2.5 rounded-full bg-destructive animate-pulse" />
          <span className="font-semibold text-foreground">{liveCount}</span>
          <span className="text-muted-foreground">Live</span>
        </div>
        <div className="flex items-center gap-1.5 text-sm">
          <span className="w-2.5 h-2.5 rounded-full bg-muted-foreground/40" />
          <span className="font-semibold text-foreground">{endedCount}</span>
          <span className="text-muted-foreground">Ended</span>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-sm mb-5">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search live blogs..." className="pl-9" />
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="rounded-xl border border-border p-5 bg-card animate-pulse h-24" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 border border-dashed border-border rounded-lg">
          <Radio className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground text-sm mb-2">No live blogs found.</p>
          <button onClick={openCreate} className="text-primary hover:underline text-sm">
            Create your first live blog →
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className={`border rounded-xl p-5 bg-card transition-colors ${
                item.is_live ? "border-destructive/30 hover:border-destructive/60" : "border-border hover:border-muted-foreground/30"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h3 className="font-heading font-bold text-base text-foreground leading-snug">
                      {item.title}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wide ${
                        item.is_live
                          ? "bg-destructive text-destructive-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {item.is_live && <span className="w-1.5 h-1.5 rounded-full bg-destructive-foreground animate-pulse" />}
                      {item.is_live ? "LIVE" : "ENDED"}
                    </span>
                    <span className="text-xs text-muted-foreground font-medium">
                      {item.entries_count || 0} entries
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground font-body flex items-center gap-1.5">
                    <span>
                      Last updated:{" "}
                      {item.updated_at
                        ? new Date(item.updated_at).toLocaleString("en-US", {
                            month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
                          })
                        : "—"}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Eye className="h-3 w-3" />
                      {item.view_count} views
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-3 flex-shrink-0">
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-muted-foreground font-medium">Live</label>
                    <Switch
                      checked={item.is_live}
                      onCheckedChange={(checked) =>
                        toggleLiveMutation.mutate({ id: item.id, is_live: checked })
                      }
                      disabled={toggleLiveMutation.isPending}
                    />
                  </div>
                  <Button variant="outline" size="sm" onClick={() => openEdit(item.id)} className="gap-1.5">
                    <Edit className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <button
                    onClick={() => setDeleteTarget(item)}
                    className="p-2 hover:bg-destructive/10 rounded-lg transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Live Blog</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <strong>"{deleteTarget?.title}"</strong> and all its entries. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              Delete Forever
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminLiveUpdatesPage;
