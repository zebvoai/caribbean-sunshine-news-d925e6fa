import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor, EditorContent, Node, mergeAttributes } from "@tiptap/react";
import { createPortal } from "react-dom";
import { encodeEmbedCode } from "@/lib/embedCode";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import CharacterCount from "@tiptap/extension-character-count";
import { Portal as TooltipPortal } from "@radix-ui/react-tooltip";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Undo,
  Redo,
  Minus,
  Share2,
  X,
  Link as LinkIcon,
  Unlink,
} from "lucide-react";

const PLATFORMS = [
  { value: "instagram", label: "Instagram" },
  { value: "twitter", label: "Twitter / X" },
  { value: "youtube", label: "YouTube" },
  { value: "tiktok", label: "TikTok" },
  { value: "spotify", label: "Spotify" },
  { value: "facebook", label: "Facebook" },
];

/** A social embed placed inside the article text; keeps its platform, link and code when saved. */
export const EmbedBlock = Node.create({
  name: "embedBlock",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    const attr = (name: string) => ({
      default: "",
      parseHTML: (el: HTMLElement) => el.getAttribute(name) || "",
      renderHTML: (attrs: Record<string, string>) => ({ [name]: attrs[name] || "" }),
    });
    return {
      "data-embed-platform": attr("data-embed-platform"),
      "data-embed-url": attr("data-embed-url"),
      "data-embed-code": attr("data-embed-code"),
    };
  },
  parseHTML() {
    return [{ tag: "div[data-embed-platform]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const platform = String(node.attrs["data-embed-platform"] || "").toUpperCase();
    const label = node.attrs["data-embed-url"] || "custom embed code";
    return ["div", mergeAttributes(HTMLAttributes), `📎 ${platform} embed: ${label}`];
  },
});

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function clickedWordRange(text: string, offset: number) {
  const before = text.slice(0, offset).match(/[^\s]+$/)?.[0].length || 0;
  const after = text.slice(offset).match(/^[^\s]+/)?.[0].length || 0;
  return { from: offset - before, to: offset + after };
}

/** Links the editor added to the article body, in reading order. */
export function listBodyLinks(html: string): { text: string; href: string }[] {
  if (!html || typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  return Array.from(doc.querySelectorAll("a[href]"))
    .map((a) => ({ text: (a.textContent || "").trim(), href: a.getAttribute("href") || "" }))
    .filter((l) => l.href);
}

const ToolbarButton = ({
  onClick,
  active,
  children,
  title,
}: {
  onClick: () => void;
  active?: boolean;
  children: React.ReactNode;
  title: string;
}) => (
  <Tooltip delayDuration={200} disableHoverableContent>
    <TooltipTrigger asChild>
      <button
    type="button"
    onMouseDown={(e) => {
      e.preventDefault();
      onClick();
    }}
    aria-label={title}
    className={`p-1.5 rounded transition-colors ${
      active
        ? "bg-primary text-primary-foreground"
        : "hover:bg-muted text-foreground"
    }`}
  >
    {children}
      </button>
    </TooltipTrigger>
    <TooltipPortal>
      <TooltipContent side="top" sideOffset={6}>{title}</TooltipContent>
    </TooltipPortal>
  </Tooltip>
);

const RichTextEditor = ({ value, onChange, placeholder }: RichTextEditorProps) => {
  const [showEmbedDialog, setShowEmbedDialog] = useState(false);
  const [embedPlatform, setEmbedPlatform] = useState("youtube");
  const [embedUrl, setEmbedUrl] = useState("");
  const [embedCode, setEmbedCode] = useState("");
  const [showLinkBar, setShowLinkBar] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const bodyLinks = useMemo(() => listBodyLinks(value), [value]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      Placeholder.configure({ placeholder: placeholder || "Write your article body here..." }),
      CharacterCount,
      EmbedBlock,
    ],
    content: value,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
  });

  const editorFrame = useRef<HTMLDivElement>(null);
  const [toolbarTop, setToolbarTop] = useState(0);
  const linkBarRef = useRef<HTMLDivElement>(null);
  const [linkPosition, setLinkPosition] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    if (!editor) return;
    const update = () => {
      const { empty, $from, from, to } = editor.state.selection;
      const inMenu = linkBarRef.current?.contains(document.activeElement);
      const eligible = !empty || ($from.parent.isTextblock && (editor.isActive("link") || /\S/.test($from.parent.textContent.charAt($from.parentOffset))));
      if ((!editor.isFocused && !inMenu && !showLinkBar) || (!eligible && !showLinkBar)) { setLinkPosition(null); return; }
      const start = editor.view.coordsAtPos(from);
      const end = editor.view.coordsAtPos(to);
      const width = showLinkBar ? Math.min(440, window.innerWidth - 32) : 180;
      const top = Math.min(end.bottom + 8, window.innerHeight - (showLinkBar ? 150 : 60));
      if (end.bottom < 0 || start.top > window.innerHeight) { setLinkPosition(null); return; }
      setLinkPosition({ left: Math.max(16, Math.min(start.left, window.innerWidth - width - 16)), top: Math.max(8, top) });
    };
    const outside = (event: PointerEvent) => {
      if (linkBarRef.current?.contains(event.target as globalThis.Node) || editor.view.dom.contains(event.target as globalThis.Node)) return;
      setShowLinkBar(false);
      setLinkPosition(null);
    };
    editor.on("selectionUpdate", update);
    editor.on("focus", update);
    editor.on("blur", update);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    document.addEventListener("pointerdown", outside);
    update();
    return () => {
      editor.off("selectionUpdate", update); editor.off("focus", update); editor.off("blur", update);
      window.removeEventListener("scroll", update, true); window.removeEventListener("resize", update);
      document.removeEventListener("pointerdown", outside);
    };
  }, [editor, showLinkBar]);

  useEffect(() => {
    const actions = editorFrame.current?.closest("main")?.querySelector<HTMLElement>("[data-article-actions]");
    if (!actions) return;
    const updateOffset = () => setToolbarTop(actions.getBoundingClientRect().height);
    updateOffset();
    const observer = new ResizeObserver(updateOffset);
    observer.observe(actions);
    return () => observer.disconnect();
  }, [editor]);


  if (!editor) return null;

  const wordCount = editor.storage.characterCount?.words() ?? 0;
  const charCount = editor.storage.characterCount?.characters() ?? 0;

  const onLink = editor.isActive("link");
  const canLink = onLink || !editor.state.selection.empty;

  const openLinkBar = () => {
    // A caret inside a word links that word; explicit selections remain unchanged.
    if (editor.state.selection.empty && !editor.isActive("link")) {
      const { $from } = editor.state.selection;
      const text = $from.parent.textContent;
      const offset = $from.parentOffset;
      const range = clickedWordRange(text, offset);
      if (range.to > range.from) editor.commands.setTextSelection({ from: $from.pos - offset + range.from, to: $from.pos - offset + range.to });
    }
    setLinkUrl(editor.getAttributes("link").href || "");
    setShowLinkBar(true);
  };

  const applyLink = () => {
    const raw = linkUrl.trim();
    if (!raw || !canLink) return;
    const href = /^(https?:\/\/|mailto:|tel:|\/)/i.test(raw) ? raw : `https://${raw}`;
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setShowLinkBar(false);
  };

  const removeLink = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setShowLinkBar(false);
  };

  const insertEmbed = () => {
    if (!embedUrl && !embedCode) return;

    editor
      .chain()
      .focus()
      .insertContent({
        type: "embedBlock",
        attrs: {
          "data-embed-platform": embedPlatform,
          "data-embed-url": embedUrl.trim(),
          "data-embed-code": encodeEmbedCode(embedCode.trim()),
        },
      })
      .run();

    // Reset
    setEmbedUrl("");
    setEmbedCode("");
    setEmbedPlatform("youtube");
    setShowEmbedDialog(false);
  };


  return (
    <div ref={editorFrame} className="border border-border rounded-lg">
      {/* Toolbar */}
      <div role="toolbar" aria-label="Article formatting" style={{ top: toolbarTop }} className="sticky z-10 flex flex-wrap items-center gap-0.5 rounded-t-lg p-2 border-b border-border bg-card shadow-sm">
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBold().run()}
          active={editor.isActive("bold")}
          title="Bold"
        >
          <Bold className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleItalic().run()}
          active={editor.isActive("italic")}
          title="Italic"
        >
          <Italic className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleStrike().run()}
          active={editor.isActive("strike")}
          title="Strikethrough"
        >
          <Strikethrough className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleCode().run()}
          active={editor.isActive("code")}
          title="Inline Code"
        >
          <Code className="h-4 w-4" />
        </ToolbarButton>
        <div className="w-px h-5 bg-border mx-1" />
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          active={editor.isActive("heading", { level: 1 })}
          title="Heading 1"
        >
          <Heading1 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          active={editor.isActive("heading", { level: 2 })}
          title="Heading 2"
        >
          <Heading2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          active={editor.isActive("heading", { level: 3 })}
          title="Heading 3"
        >
          <Heading3 className="h-4 w-4" />
        </ToolbarButton>
        <div className="w-px h-5 bg-border mx-1" />
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          active={editor.isActive("bulletList")}
          title="Bullet List"
        >
          <List className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          active={editor.isActive("orderedList")}
          title="Ordered List"
        >
          <ListOrdered className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          active={editor.isActive("blockquote")}
          title="Blockquote"
        >
          <Quote className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          active={false}
          title="Divider"
        >
          <Minus className="h-4 w-4" />
        </ToolbarButton>
        <div className="w-px h-5 bg-border mx-1" />
        <ToolbarButton onClick={openLinkBar} active={onLink || showLinkBar} title="Add or edit link">
          <LinkIcon className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton onClick={removeLink} active={false} title="Remove link">
          <Unlink className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => setShowEmbedDialog(true)}
          active={showEmbedDialog}
          title="Insert embed at the cursor"
        >
          <span className="flex items-center gap-1 text-xs font-medium px-1">
            <Share2 className="h-4 w-4" />
            Embed
          </span>
        </ToolbarButton>
        <div className="w-px h-5 bg-border mx-1" />
        <ToolbarButton
          onClick={() => editor.chain().focus().undo().run()}
          active={false}
          title="Undo"
        >
          <Undo className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().redo().run()}
          active={false}
          title="Redo"
        >
          <Redo className="h-4 w-4" />
        </ToolbarButton>
      </div>

      {/* Link-only controls stay beside the text, not in a formatting menu. */}
      {linkPosition && createPortal(
        <div ref={linkBarRef} role="toolbar" aria-label="Article link controls" style={{ position: "fixed", ...linkPosition, width: showLinkBar ? Math.min(440, window.innerWidth - 32) : undefined }} className="z-50 max-w-[calc(100vw-32px)] rounded-xl border border-border bg-card p-2 shadow-lg">
        {!showLinkBar ? (
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={openLinkBar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-primary hover:bg-muted">
            <LinkIcon className="h-4 w-4" />{onLink ? "Edit backlink" : "Add backlink"}
          </button>
        ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              autoFocus
              aria-label="Link address"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyLink();
                }
                if (e.key === "Escape") { setShowLinkBar(false); editor.commands.focus(); }
              }}
              placeholder="https://www.dominicanews.dm/news/..."
              className="w-60 max-w-full border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <button
              type="button"
              onClick={applyLink}
              disabled={!linkUrl.trim() || !canLink}
              className="px-4 py-2 bg-primary text-primary-foreground text-sm rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {onLink ? "Update link" : "Add link"}
            </button>
            {onLink && (
              <button
                type="button"
                onClick={removeLink}
                className="px-4 py-2 border border-border text-sm rounded-md hover:bg-muted transition-colors"
              >
                Remove link
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowLinkBar(false)}
              className="px-4 py-2 border border-border text-sm rounded-md hover:bg-muted transition-colors"
            >
              Cancel
            </button>
          </div>
          {!canLink && (
            <p className="text-xs text-muted-foreground">Select the words you want to link first.</p>
          )}
        </div>
        )}
        </div>
      , document.body)}

      {/* Embed insertion dialog */}
      {showEmbedDialog && (
        <div className="border-b border-border bg-muted/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-foreground">Insert Social Embed</h4>
            <button
              type="button"
              onClick={() => setShowEmbedDialog(false)}
              className="p-1 hover:bg-muted rounded transition-colors"
            >
              <X className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            The embed is placed where your cursor is in the article text, so you can put it between any two paragraphs. Drag the block to move it.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">Platform</label>
              <select
                value={embedPlatform}
                onChange={(e) => setEmbedPlatform(e.target.value)}
                className="w-full border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 bg-background"
              >
                {PLATFORMS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">URL</label>
              <input
                type="url"
                value={embedUrl}
                onChange={(e) => setEmbedUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=..."
                className="w-full border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">
              Custom Embed Code <span className="text-muted-foreground font-normal">(optional — use if URL doesn't work)</span>
            </label>
            <textarea
              value={embedCode}
              onChange={(e) => setEmbedCode(e.target.value)}
              placeholder='<iframe src="..." />'
              rows={2}
              className="w-full border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 font-mono"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={insertEmbed}
              disabled={!embedUrl && !embedCode}
              className="px-4 py-2 bg-primary text-primary-foreground text-sm rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Insert at Cursor
            </button>
            <button
              type="button"
              onClick={() => setShowEmbedDialog(false)}
              className="px-4 py-2 border border-border text-sm rounded-md hover:bg-muted transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Editor */}
      <EditorContent
        editor={editor}
        className="prose prose-sm max-w-none p-4 min-h-[300px] focus-within:outline-none [&_.ProseMirror]:outline-none [&_.ProseMirror_a]:text-primary [&_.ProseMirror_a]:font-semibold [&_.ProseMirror_a]:underline [&_.ProseMirror_a]:decoration-2 [&_.ProseMirror_a]:underline-offset-2 [&_.ProseMirror_a]:bg-primary/10 [&_.ProseMirror_a]:rounded [&_.ProseMirror_a]:px-0.5 [&_.ProseMirror]:min-h-[280px] [&_.ProseMirror_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)] [&_.ProseMirror_p.is-editor-empty:first-child::before]:text-muted-foreground [&_.ProseMirror_p.is-editor-empty:first-child::before]:float-left [&_.ProseMirror_p.is-editor-empty:first-child::before]:pointer-events-none"
      />
      {/* Links in this article */}
      <div className="px-4 py-3 border-t border-border bg-muted/10" data-testid="body-links">
        <p className="text-xs font-semibold text-foreground">
          Links in this article ({bodyLinks.length})
        </p>
        {bodyLinks.length === 0 ? (
          <p className="text-xs text-muted-foreground mt-1">
            No links yet. The website shows only the links you add here.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {bodyLinks.map((l, i) => (
              <li key={`${l.href}-${i}`} className="text-xs flex flex-wrap gap-x-2">
                <span className="font-medium text-foreground">{l.text || "(no text)"}</span>
                <a
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline break-all"
                >
                  {l.href}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* Counters */}
      <div className="flex gap-4 px-4 py-2 border-t border-border bg-muted/20 text-xs text-muted-foreground">
        <span>{wordCount} words</span>
        <span>{charCount} characters</span>
      </div>
    </div>
  );
};

export default RichTextEditor;
