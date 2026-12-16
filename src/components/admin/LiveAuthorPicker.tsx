import { Check, ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { MongoAuthor } from "@/lib/mongoApi";

const MAX_SELECTED_AUTHORS = 6;

interface LiveAuthorPickerProps {
  id?: string;
  authors: MongoAuthor[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  isLoading?: boolean;
}

/** Select one or more newsroom authors for an individual live timeline entry. */
const LiveAuthorPicker = ({
  id,
  authors,
  selectedIds,
  onChange,
  disabled = false,
  isLoading = false,
}: LiveAuthorPickerProps) => {
  const selectedNames = selectedIds
    .map((selectedId) => authors.find((author) => author.id === selectedId)?.full_name)
    .filter((name): name is string => Boolean(name));

  const selectionFull = selectedIds.length >= MAX_SELECTED_AUTHORS;

  const toggleAuthor = (authorId: string) => {
    if (selectionFull && !selectedIds.includes(authorId)) return;
    onChange(
      selectedIds.includes(authorId)
        ? selectedIds.filter((id) => id !== authorId)
        : [...selectedIds, authorId]
    );
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled || isLoading}
          className="h-auto min-h-10 w-full justify-between gap-3 px-3 py-2 text-left font-normal sm:max-w-md"
        >
          <span className={selectedNames.length ? "text-foreground" : "text-muted-foreground"}>
            {isLoading
              ? "Loading authors..."
              : selectedNames.length
                ? selectedNames.join(", ")
                : "Select authors..."}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(22rem,calc(100vw-2rem))] p-2">
        <p className="px-3 pb-2 text-xs text-muted-foreground">Select up to {MAX_SELECTED_AUTHORS} authors.</p>
        <div className="max-h-64 overflow-y-auto" aria-label="Live update authors">
          {authors.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No author profiles available. Add one in Authors first.
            </p>
          ) : (
            authors.map((author) => {
              const selected = selectedIds.includes(author.id);
              return (
                <button
                  key={author.id}
                  type="button"
                  role="checkbox"
                  aria-checked={selected}
                  disabled={!selected && selectionFull}
                  onClick={() => toggleAuthor(author.id)}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border ${selected ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>
                    {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{author.full_name}</span>
                    {author.role && <span className="block truncate text-xs text-muted-foreground">{author.role}</span>}
                  </span>
                </button>
              );
            })
          )}
        </div>
        {selectedIds.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange([])}
            className="mt-2 w-full justify-center gap-1.5 text-muted-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear selection
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
};

export default LiveAuthorPicker;
