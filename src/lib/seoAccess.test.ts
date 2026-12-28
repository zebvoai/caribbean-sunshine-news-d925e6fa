import { describe, expect, it } from "vitest";
import { issueAiSession, matchesPassword, verifyAiSession } from "../../supabase/functions/generate-seo/access";
const password = "only-a-test-password";
const key = "only-a-test-encryption-key-with-64-characters-long-for-this-test-code";
const now = 1700000000000;
describe("CMS AI access", () => {
  it("verifies the existing password, never a browser-only flag", () => {
    expect(matchesPassword(password, password)).toBe(true);
    expect(matchesPassword("wrong", password)).toBe(false);
    expect(matchesPassword("short", "short")).toBe(false);
  });
  it("accepts a valid encrypted one-hour AI session", () => {
    expect(verifyAiSession(issueAiSession(password, key, now), password, key, now + 1000)).toBe(true);
  });
  it("rejects expired sessions", () => {
    expect(verifyAiSession(issueAiSession(password, key, now), password, key, now + 3600000)).toBe(false);
  });
  it("revokes all AI sessions when the existing password changes", () => {
    expect(verifyAiSession(issueAiSession(password, key, now), "changed-test-password", key, now + 1000)).toBe(false);
  });
  it("rejects forged sessions and changed encryption keys", () => {
    const token = issueAiSession(password, key, now);
    expect(verifyAiSession("browser-claims-admin", password, key, now)).toBe(false);
    expect(verifyAiSession(token, password, key + "changed", now)).toBe(false);
    expect(verifyAiSession(token.slice(0, -5) + "badxx", password, key, now)).toBe(false);
  });
});
