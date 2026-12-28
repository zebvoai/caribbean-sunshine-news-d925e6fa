import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it } from "vitest";
import DiscardArticleChanges from "./DiscardArticleChanges";

afterEach(cleanup);
it("keeps edits on cancellation and leaves only after discard confirmation", async () => {
  render(<MemoryRouter initialEntries={["/edit"]}><Routes><Route path="/edit" element={<><input aria-label="Article text" defaultValue="Saved text" /><DiscardArticleChanges /></>} /><Route path="/admin/articles" element={<h1>Articles list</h1>} /></Routes></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Article text"), { target: { value: "Unsaved change" } });
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  fireEvent.click(await screen.findByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Article text")).toHaveValue("Unsaved change");
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.click(dialog.querySelector("button:last-child")!);
  expect(await screen.findByRole("heading", { name: "Articles list" })).toBeInTheDocument();
});