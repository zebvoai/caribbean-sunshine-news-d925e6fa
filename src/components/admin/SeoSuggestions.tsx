import { Check, Sparkles } from "lucide-react";

export default function SeoSuggestions({ choices, value, onSelect, field }: { choices: string[]; value: string; onSelect: (value: string) => void; field: "headline" | "description" }) {
  if (!choices.length) return null;
  return (
    <fieldset className="mt-3 space-y-2 rounded-xl border border-border bg-muted/30 p-3">
      <legend className="px-1 text-xs font-semibold text-foreground">Choose a {field}</legend>
      <p className="text-xs text-muted-foreground">Five AI suggestions. The recommended option is selected automatically.</p>
      {choices.map((choice, index) => (
        <label key={choice} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${value === choice ? "border-primary bg-primary/5" : "border-border bg-background hover:border-primary/40"}`}>
          <input type="radio" name={`seo-${field}`} value={choice} checked={value === choice} onChange={() => onSelect(choice)} className="mt-1 accent-primary" />
          <span className="min-w-0 flex-1 text-sm leading-relaxed">
            {choice}
            <span className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
              {index === 0 && <span className="inline-flex items-center gap-1 font-semibold text-primary"><Sparkles className="h-3 w-3" />Recommended</span>}
              {choice.length} characters
              {value === choice && <span className="inline-flex items-center gap-1 text-primary"><Check className="h-3 w-3" />Selected</span>}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}