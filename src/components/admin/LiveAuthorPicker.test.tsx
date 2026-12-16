import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LiveAuthorPicker from "./LiveAuthorPicker";
import type { MongoAuthor } from "@/lib/mongoApi";

const authors = [
  { id: "author-1", full_name: "Marissa Laurent", role: "Reporter" },
  { id: "author-2", full_name: "Rhea Laurent", role: "Editor" },
] as MongoAuthor[];

afterEach(cleanup);

describe("LiveAuthorPicker", () => {
  it("lets an editor choose more than one author profile", () => {
    const onChange = vi.fn();
    const { rerender } = render(<LiveAuthorPicker authors={authors} selectedIds={[]} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Select authors..." }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Marissa Laurent/ }));
    expect(onChange).toHaveBeenLastCalledWith(["author-1"]);

    rerender(<LiveAuthorPicker authors={authors} selectedIds={["author-1"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Rhea Laurent/ }));
    expect(onChange).toHaveBeenLastCalledWith(["author-1", "author-2"]);
  });

  it("stops unchecked options at six while still allowing removals", () => {
    const onChange = vi.fn();
    const sevenAuthors = Array.from({ length: 7 }, (_, index) => ({
      ...authors[0],
      id: `author-${index + 1}`,
      full_name: `Author ${index + 1}`,
    }));
    const selectedIds = sevenAuthors.slice(0, 6).map((author) => author.id);
    render(<LiveAuthorPicker authors={sevenAuthors} selectedIds={selectedIds} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: sevenAuthors.slice(0, 6).map((author) => author.full_name).join(", ") }));
    const seventh = screen.getByRole("checkbox", { name: /Author 7/ });
    expect(seventh).toBeDisabled();
    fireEvent.click(seventh);
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox", { name: /Author 6/ }));
    expect(onChange).toHaveBeenCalledWith(selectedIds.slice(0, 5));
  });

  it("shows selected names and can remove an author", () => {
    const onChange = vi.fn();
    render(<LiveAuthorPicker authors={authors} selectedIds={["author-1"]} onChange={onChange} />);

    expect(screen.getByRole("button", { name: "Marissa Laurent" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Marissa Laurent" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Marissa Laurent/ }));
    expect(onChange).toHaveBeenCalledWith([]);
  });
});
