import { describe, it, expect } from "vitest";
import { headlineFits, headlineLimit } from "./headlineLimits";
describe("per-article long headlines", () => {
  it("keeps the standard article at 60 characters", () => { expect(headlineLimit(false)).toBe(60); expect(headlineFits("a".repeat(61), false)).toBe(false); });
  it("allows up to 200 characters after this article is unlocked", () => { expect(headlineFits("a".repeat(200), true)).toBe(true); expect(headlineFits("a".repeat(201), true)).toBe(false); });
  it("does not unlock a different article", () => { expect(headlineFits("a".repeat(80), true)).toBe(true); expect(headlineFits("a".repeat(80), false)).toBe(false); });
});
