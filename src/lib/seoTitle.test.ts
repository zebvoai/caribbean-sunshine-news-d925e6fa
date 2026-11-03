import { describe, it, expect } from "vitest";
import { buildSeoTitle } from "./seoTitle";

describe("buildSeoTitle", () => {
  it("keeps short titles intact with the brand suffix", () => {
    expect(buildSeoTitle("Roseau Market Day")).toBe("Roseau Market Day | Dominica News");
  });

  it("never exceeds 60 characters for long headlines", () => {
    const t = buildSeoTitle("Dominica Holds Market Day With A Difference In Roseau This Weekend For Farmers");
    expect(t.length).toBeLessThanOrEqual(60);
    expect(t.endsWith("… | Dominica News")).toBe(true);
  });
});
