import { describe, expect, it } from "vitest";
import { dominicaInputToDate, toDominicaInput } from "./dominicaTime";

describe("Dominica time pickers", () => {
  it("reads a picked time as Dominica time (AST, UTC-4), not the browser's or the server's", () => {
    expect(dominicaInputToDate("2027-01-01T09:00")?.toISOString()).toBe("2027-01-01T13:00:00.000Z");
  });
  it("shows a stored time back as the same Dominica time", () => {
    expect(toDominicaInput("2027-01-01T13:00:00.000Z")).toBe("2027-01-01T09:00");
    expect(toDominicaInput(dominicaInputToDate("2027-06-15T23:30"))).toBe("2027-06-15T23:30");
  });
  it("rejects an empty or malformed time", () => {
    expect(dominicaInputToDate("")).toBeNull();
    expect(dominicaInputToDate("tomorrow")).toBeNull();
    expect(toDominicaInput(null)).toBe("");
  });
});
