import { useState } from "react";
import { ChevronDown, ChevronUp, FileText } from "lucide-react";
import { cn } from "@/lib/utils";

const SECTION_CLASSES = "bg-card border border-border/60 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm";
export const LABEL_CLASSES = "block text-[13px] font-semibold text-foreground mb-2 font-body";
export const INPUT_CLASSES =
  "w-full border border-border/60 rounded-xl px-4 py-2.5 text-[13px] font-body focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/30 bg-muted/20 hover:bg-muted/30 transition-colors";

export const ArticleSection = ({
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

export const ArticleToggle = ({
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

