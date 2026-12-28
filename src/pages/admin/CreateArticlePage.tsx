import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import RichTextEditor from "@/components/admin/RichTextEditor";
import ImageUploader from "@/components/admin/ImageUploader";
import type { SocialEmbed } from "@/components/admin/SocialEmbedsEditor";
import { Save, Send, Clock, Pin, Star, Zap, Loader2, ChevronDown, ChevronUp, History, Sparkles, ArrowLeft, FileText, Image as ImageIcon, Users, Settings2, Search, PenLine } from "lucide-react";
import SeoCharCount from "@/components/admin/SeoCharCount";
import { cn } from "@/lib/utils";
import { mongoApi, MongoCategory, MongoAuthor, MongoTag } from "@/lib/mongoApi";

const SECTION_CLASSES = "bg-card border border-border/60 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm";
const LABEL_CLASSES = "block text-[13px] font-semibold text-foreground mb-2 font-body";
const INPUT_CLASSES =
  "w-full border border-border/60 rounded-xl px-4 py-2.5 text-[13px] font-body focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/30 bg-muted/20 hover:bg-muted/30 transition-colors";

const Section = ({
  title, children, collapsible = false, description, icon: Icon = FileText, id,
}: {
  title: string;
  children: React.ReactNode;
  collapsible?: boolean;
  description?: string;
  icon?: React.ElementType;
  id?: string;
}) => {
  const [open, setOpen] = useState(true);
  return (
    <section id={id} aria-label={title} className={cn(SECTION_CLASSES, "scroll-mt-36")}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-4 w-4" /></span>
          <div>
            <h2 className="text-base font-body font-semibold text-foreground">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
          </div>
        </div>
        {collapsible && (
          <button type="button" aria-label={`${open ? "Collapse" : "Expand"} ${title}`} aria-expanded={open}
            onClick={() => setOpen((o) => !o)} className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        )}
      </div>
      {open && <div className="space-y-5">{children}</div>}
    </section>
  );
};

const Toggle = ({
  checked,
  onChange,
  label,
  icon: Icon,
  colorClass = "bg-primary",
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  icon: React.ElementType;
  colorClass?: string;
}) => (
  <label className="flex items-center justify-between gap-3 cursor-pointer py-2">
    <span className="flex items-center gap-2 text-sm font-medium text-foreground">
      <Icon className="h-4 w-4 text-muted-foreground" />
      {label}
    </span>
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative w-11 h-6 rounded-full transition-all duration-300",
        checked ? colorClass : "bg-muted/60"
      )}
    >
      <span
        className={cn(
          "absolute left-0 top-1 w-4 h-4 bg-primary-foreground rounded-full shadow transition-transform",
          checked ? "translate-x-6" : "translate-x-1"
        )}
      />
    </button>
  </label>
);

const generateSlugLocal = (text: string) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .substring(0, 80);

const CreateArticlePage = () => {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [categories, setCategories] = useState<MongoCategory[]>([]);
  const [authors, setAuthors] = useState<MongoAuthor[]>([]);
  const [availableTags, setAvailableTags] = useState<MongoTag[]>([]);

  // Form state
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [body, setBody] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [coverImageAlt, setCoverImageAlt] = useState("");
  const [seoH1, setSeoH1] = useState("");
  const [authorId, setAuthorId] = useState("");
  const [primaryCategoryId, setPrimaryCategoryId] = useState("");
  const [additionalCategories, setAdditionalCategories] = useState<string[]>([]);
  const [socialEmbeds, setSocialEmbeds] = useState<SocialEmbed[]>([]);
  const [isPinned, setIsPinned] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBreaking, setIsBreaking] = useState(false);
  const [scheduledFor, setScheduledFor] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [backdateAt, setBackdateAt] = useState("");
  const [backdating, setBackdating] = useState(false);
  const [generatingTitle, setGeneratingTitle] = useState(false);
  const [generatingExcerpt, setGeneratingExcerpt] = useState(false);

  const handleGenerateTitle = async () => {
    if (!body.trim() && !excerpt.trim()) {
      toast.error("Add article body or excerpt first");
      return;
    }
    setGeneratingTitle(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-seo", {
        body: { title: "", excerpt: excerpt.trim(), body },
      });
      if (error) throw error;
      if (data?.meta_title) setTitle(data.meta_title.substring(0, 60));
      toast.success("Title generated!");
    } catch (err: any) {
      toast.error(err.message || "Failed to generate title");
    } finally {
      setGeneratingTitle(false);
    }
  };

  const handleGenerateExcerpt = async () => {
    if (!title.trim() && !body.trim()) {
      toast.error("Add a title or body first");
      return;
    }
    setGeneratingExcerpt(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-excerpt", {
        body: { title: title.trim(), body },
      });
      if (error) throw error;
      if (data?.excerpt) setExcerpt(data.excerpt.substring(0, 160));
      toast.success("Excerpt generated!");
    } catch (err: any) {
      toast.error(err.message || "Failed to generate excerpt");
    } finally {
      setGeneratingExcerpt(false);
    }
  };

  useEffect(() => {
    mongoApi.getCategories().then(setCategories).catch(console.error);
    mongoApi.getAuthors().then(setAuthors).catch(console.error);
    mongoApi.getTags().then(setAvailableTags).catch(console.error);
  }, []);

  const handleTitleBlur = () => {
    if (title && !slug) setSlug(generateSlugLocal(title));
  };

  const saveArticle = async (
    status: "draft" | "published" | "scheduled" = "draft",
    scheduledAt?: string,
    customPublishedAt?: string
  ): Promise<string | null> => {
    if (!title.trim()) { toast.error("Title is required"); return null; }
    if (title.trim().length < 30) { toast.error("Title must be at least 30 characters"); return null; }
    if (title.trim().length > 60) { toast.error("Title must be at most 60 characters"); return null; }
    if (!slug.trim()) { toast.error("Slug is required"); return null; }
    if (!excerpt.trim()) { toast.error("Excerpt is required"); return null; }
    if (excerpt.trim().length < 120) { toast.error("Excerpt must be at least 120 characters — Google favours 140–160 for meta description"); return null; }
    if (!body.trim() || body === "<p></p>") { toast.error("Article body is required"); return null; }
    if (coverImageUrl && !coverImageAlt.trim()) { toast.error("Cover image alt text is required for SEO and accessibility"); return null; }

    const payload = {
      title: title.trim(),
      slug: slug.trim(),
      excerpt: excerpt.trim(),
      body,
      cover_image_url: coverImageUrl || null,
      cover_image_alt: coverImageAlt || null,
      author_id: authorId || null,
      primary_category_id: primaryCategoryId || null,
      additional_category_ids: additionalCategories,
      is_pinned: isPinned,
      is_featured: isFeatured,
      is_breaking: isBreaking,
      tags: selectedTags,
      meta_title: title.trim().substring(0, 60),
      meta_description: excerpt.trim().substring(0, 160),
      seo_h1: seoH1.trim() || null,
      publication_status: status,
      published_at: customPublishedAt || (status === "published" ? new Date().toISOString() : null),
      scheduled_for: scheduledAt || null,
      social_embeds: socialEmbeds.map((e) => ({
        platform: e.platform,
        embed_url: e.embed_url || null,
        embed_code: e.embed_code || null,
      })),
    };

    const { id } = await mongoApi.createArticle(payload);
    return id;
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const id = await saveArticle("draft");
      if (id) {
        toast.success("Article saved as draft");
        navigate("/admin/articles");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const id = await saveArticle("published");
      if (id) {
        toast.success("Article published successfully!");
        navigate("/admin/articles");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to publish");
    } finally {
      setPublishing(false);
    }
  };

  const handleBackdatePublish = async () => {
    if (!backdateAt) { toast.error("Please select a backdate"); return; }
    const bd = new Date(backdateAt);
    if (bd >= new Date()) { toast.error("Backdate must be in the past"); return; }
    setBackdating(true);
    try {
      const id = await saveArticle("published", undefined, bd.toISOString());
      if (id) {
        toast.success("Article published with backdate!");
        navigate("/admin/articles");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to publish");
    } finally {
      setBackdating(false);
    }
  };


  const handleSchedule = async () => {
    if (!scheduledFor) { toast.error("Please select a date and time to schedule"); return; }
    setScheduling(true);
    try {
      const id = await saveArticle("scheduled", scheduledFor);
      if (id) {
        toast.success("Article scheduled!");
        navigate("/admin/articles");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to schedule");
    } finally {
      setScheduling(false);
    }
  };

  const toggleAdditionalCategory = (id: string) => {
    setAdditionalCategories((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-12 sm:px-7 lg:px-8">
      <div className="sticky top-0 z-20 -mx-4 mb-7 border-b border-border/60 bg-background/95 px-4 py-4 backdrop-blur-xl sm:-mx-7 sm:px-7 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/admin/articles" aria-label="Back to articles" className="rounded-xl border border-border bg-card p-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><ArrowLeft className="h-4 w-4" /></Link>
            <div>
              <div className="flex items-center gap-2.5"><h1 className="text-xl font-heading font-bold tracking-tight text-foreground">Create Article</h1><span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">New</span></div>
              <p className="mt-0.5 text-xs text-muted-foreground">Your next story starts here. Changes are not saved automatically.</p>
            </div>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <button type="button" onClick={handleSaveDraft} disabled={saving}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-muted disabled:opacity-60 sm:flex-none">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save as Draft
            </button>
            <button type="button" onClick={handlePublish} disabled={publishing}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-60 sm:flex-none">
              {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Publish Now
            </button>
          </div>
        </div>
      </div>

      <nav aria-label="Article sections" className="mb-6 flex flex-wrap items-center gap-2">
        {[{ id: "article-details", label: "Write story", icon: PenLine }, { id: "cover-image", label: "Cover image", icon: ImageIcon }, { id: "article-organize", label: "Organize", icon: Users }, { id: "article-publishing", label: "Publishing", icon: Settings2 }].map(({ id, label, icon: Icon }, i) => (
          <button key={id} type="button" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="flex items-center gap-2 rounded-full border border-border/60 bg-card px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary">
            <Icon className="h-3.5 w-3.5" /><span>{label}</span><span className="ml-1 text-[10px] text-muted-foreground/60">0{i + 1}</span>
          </button>
        ))}
      </nav>
      <form className="grid items-start gap-6 min-[1100px]:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_340px]" onSubmit={(e) => e.preventDefault()}>
        <div className="min-w-0 space-y-6">
        {/* Article Details */}
        <Section title="Article Details" id="article-details" icon={PenLine} description="Start with a clear headline, then tell the story.">
          <div>
            <label className={LABEL_CLASSES}>
              Title & Meta Title *{" "}
              <SeoCharCount value={title} max={60} idealMin={30} idealMax={60} />
            </label>
            <input
              type="text"
              aria-label="Title & Meta Title"
              value={title}
              onChange={(e) => setTitle(e.target.value.substring(0, 60))}
              onBlur={handleTitleBlur}
              placeholder="Enter article title (also used as SEO meta title)..."
              className={`${INPUT_CLASSES} !text-lg font-semibold !bg-background !py-3.5`}
              required
            />
            <div className="flex items-center justify-between mt-1.5">
              <p className="text-[11px] text-muted-foreground">Used as both the article headline and Google search title</p>
              <button
                type="button"
                onClick={handleGenerateTitle}
                disabled={generatingTitle}
                className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold text-secondary hover:bg-secondary/10 rounded-lg transition-colors disabled:opacity-50"
              >
                {generatingTitle ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                {generatingTitle ? "Generating…" : "Auto-generate"}
              </button>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASSES}>Slug *</label>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="article-slug"
                className={`${INPUT_CLASSES} font-mono text-xs`}
                required
              />
              <button
                type="button"
                onClick={() => title && setSlug(generateSlugLocal(title))}
                disabled={!title}
                className="px-3 py-2 border border-border rounded-md text-sm hover:bg-muted transition-colors disabled:opacity-50"
              >
                Regenerate
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              URL: /news/<span className="font-mono text-primary">{slug || "your-slug"}</span>
            </p>
          </div>

          <div>
            <label className={LABEL_CLASSES}>
              Excerpt & Meta Description *{" "}
              <SeoCharCount value={excerpt} max={160} idealMin={120} idealMax={160} />
            </label>
            <textarea
              aria-label="Excerpt & Meta Description"
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value.substring(0, 160))}
              placeholder="Brief summary (also used as SEO meta description)..."
              rows={3}
              className={INPUT_CLASSES}
              required
            />
            <div className="flex items-center justify-between mt-1.5">
              <p className="text-[11px] text-muted-foreground">Used as both the article summary and Google search description</p>
              <button
                type="button"
                onClick={handleGenerateExcerpt}
                disabled={generatingExcerpt}
                className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold text-secondary hover:bg-secondary/10 rounded-lg transition-colors disabled:opacity-50"
              >
                {generatingExcerpt ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                {generatingExcerpt ? "Generating…" : "Auto-generate"}
              </button>
            </div>
          </div>

          <details className="rounded-xl border border-border/60 bg-muted/10 p-4">
            <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Advanced headline settings <span className="font-normal">· optional</span></summary>
            <div className="mt-4">
            <label className={LABEL_CLASSES}>
              SEO H1 Override <span className="text-muted-foreground font-normal">(optional)</span>{" "}
              <span className="text-[11px] font-normal text-muted-foreground">{seoH1.length}/90</span>
            </label>
            <input
              type="text"
              aria-label="SEO H1 Override"
              value={seoH1}
              onChange={(e) => setSeoH1(e.target.value.substring(0, 90))}
              placeholder='e.g. "Roseau man charged with theft — Dominica News"'
              className={INPUT_CLASSES}
            />
            <p className="text-[11px] text-muted-foreground mt-1.5">
              Optional keyword-rich headline shown on the article page. Leave blank to use the meta title. Ideal when the meta title omits "Dominica" or the primary entity.
            </p>
            </div>
          </details>
        </Section>

        <Section title="Article Body" icon={FileText} description="Select text to format it. Use Embed to insert media anywhere.">
          <div>
            <RichTextEditor value={body} onChange={setBody} />
          </div>
        </Section>

        {/* Cover Image */}
        <Section title="Cover Image" id="cover-image" icon={ImageIcon} description="Choose the image readers see with your story.">
          <ImageUploader
            imageUrl={coverImageUrl}
            imageAlt={coverImageAlt}
            onImageUrlChange={setCoverImageUrl}
            onImageAltChange={setCoverImageAlt}
          />
        </Section>

        </div>
        <aside aria-label="Article settings" className="min-w-0 space-y-6">
        {/* Author & Categories */}
        <Section title="Author & Categories" id="article-organize" icon={Users} description="Give your story a byline and a home." collapsible>
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className={LABEL_CLASSES}>Author</label>
              <select
                aria-label="Author"
                value={authorId}
                onChange={(e) => setAuthorId(e.target.value)}
                className={`${INPUT_CLASSES} bg-background`}
              >
                <option value="">Select author...</option>
                {authors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASSES}>Primary Category</label>
              <select
                aria-label="Primary Category"
                value={primaryCategoryId}
                onChange={(e) => setPrimaryCategoryId(e.target.value)}
                className={`${INPUT_CLASSES} bg-background`}
              >
                <option value="">Select category...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASSES}>Additional Categories</label>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={additionalCategories.includes(c.id)}
                  onClick={() => toggleAdditionalCategory(c.id)}
                  className={cn(
                    "px-3 py-1 rounded-full text-sm font-medium border transition-colors",
                    additionalCategories.includes(c.id)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border text-foreground hover:border-primary hover:text-primary"
                  )}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {/* Tags */}
          <div>
            <label className={LABEL_CLASSES}>Tags</label>
            <div className="flex flex-wrap gap-2">
              {availableTags.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={selectedTags.includes(t.slug)}
                  onClick={() =>
                    setSelectedTags((prev) =>
                      prev.includes(t.slug) ? prev.filter((s) => s !== t.slug) : [...prev, t.slug]
                    )
                  }
                  className={cn(
                    "px-3 py-1 rounded-full text-sm font-medium border transition-colors flex items-center gap-1.5",
                    selectedTags.includes(t.slug)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border text-foreground hover:border-primary hover:text-primary"
                  )}
                >
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: t.color || "#6b7280" }} />
                  {t.name}
                </button>
              ))}
              {availableTags.length === 0 && (
                <p className="text-xs text-muted-foreground">No tags created yet. Go to Tags in the sidebar to create some.</p>
              )}
            </div>
          </div>
        </Section>

        {/* Publishing Options */}
        <Section title="Publishing Options" id="article-publishing" icon={Settings2} description="Control how and when your story appears." collapsible>
          <div className="divide-y divide-border">
            <Toggle checked={isPinned} onChange={setIsPinned} label="Pin Article" icon={Pin} />
            <Toggle checked={isFeatured} onChange={setIsFeatured} label="Featured Story" icon={Star} />
            <Toggle checked={isBreaking} onChange={setIsBreaking} label="Breaking News" icon={Zap} colorClass="bg-destructive" />
          </div>

          <details className="rounded-xl border border-border/60 p-4">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4 text-primary" />Schedule for Later</summary>
            <div className="mt-3">
            <input
              type="datetime-local"
              aria-label="Schedule for Later"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              min={new Date().toISOString().slice(0, 16)}
              className={INPUT_CLASSES}
            />
            <p className="text-[11px] text-muted-foreground/60 mt-1.5 font-body">
              Times are in Dominica time (AST, UTC-4)
            </p>
            <button type="button" onClick={handleSchedule} disabled={scheduling || !scheduledFor} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {scheduling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}Schedule
            </button>
            </div>
          </details>

          {/* Backdate Publishing */}
          <details className="border border-border/60 rounded-xl p-4 bg-muted/10">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                <History className="h-4 w-4 text-muted-foreground" />
                Backdate Publish
            </summary>
            <div className="mt-3">
            <p className="text-[11px] text-muted-foreground/60 mb-2 font-body">Publish with a past date so the article appears as if it was posted earlier.</p>
            <input
              type="datetime-local"
              aria-label="Backdate Publish"
              value={backdateAt}
              onChange={(e) => setBackdateAt(e.target.value)}
              max={new Date().toISOString().slice(0, 16)}
              className={INPUT_CLASSES}
            />
            <button type="button" onClick={handleBackdatePublish} disabled={backdating || !backdateAt} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50">
              {backdating ? <Loader2 className="h-4 w-4 animate-spin" /> : <History className="h-4 w-4" />}Publish (Backdated)
            </button>
            </div>
          </details>
        </Section>

        <Section title="Search Preview" icon={Search} description="A guide to how your story may look in search.">
          <div className="space-y-2 break-words rounded-xl border border-border/60 bg-background p-4">
            <p className="text-xs font-semibold text-foreground">Dominica News</p>
            <p className="truncate text-[11px] text-muted-foreground">/news/{slug || "your-article-slug"}</p>
            <p className="text-lg leading-snug font-medium text-primary">{title || "Your article headline appears here"}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{excerpt || "Add a clear summary to help readers understand your story before they click."}</p>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">Search engines may choose a different title or description. This preview is illustrative.</p>
        </Section>
        <div className="rounded-2xl border border-primary/15 bg-primary/5 p-5">
          <p className="flex items-center gap-2 text-xs font-semibold text-primary"><PenLine className="h-4 w-4" /> Before you publish</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Check your facts, credit your sources, and describe the cover image. Required fields are marked *.</p>
        </div>
        </aside>
      </form>
    </div>
  );
};

export default CreateArticlePage;
