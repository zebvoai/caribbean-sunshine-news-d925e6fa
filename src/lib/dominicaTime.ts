/** Date-and-time pickers in the CMS are always read as Dominica time (AST, UTC-4, no daylight saving). */
const OFFSET = "-04:00";
const OFFSET_MS = 4 * 60 * 60 * 1000;

/** "2027-01-01T09:00" picked in a form → the real instant, whatever the editor's own timezone is. */
export function dominicaInputToDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value || "")) return null;
  const date = new Date(`${value}${OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** A stored instant → the value a datetime-local picker shows for Dominica time. */
export function toDominicaInput(value: string | Date | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - OFFSET_MS).toISOString().slice(0, 16);
}
