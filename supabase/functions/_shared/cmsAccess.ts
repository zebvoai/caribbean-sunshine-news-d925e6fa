import { createHash, timingSafeEqual, randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { Buffer } from "node:buffer";
const digest = (value: string) => createHash("sha256").update(value).digest();
export function matchesPassword(given: string, expected: string): boolean {
  return expected.length >= 12 && timingSafeEqual(digest(given), digest(expected));
}
export function issueAiSession(password: string, secret: string, now = Date.now()): string {
  if (password.length < 12 || secret.length < 32) throw new Error("AI access is not configured.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", digest(secret), iv);
  const payload = JSON.stringify({ purpose: "cms-seo", version: digest(password).toString("hex"), expires: now + 60 * 60 * 1000 });
  const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}
export function verifyAiSession(token: string, password: string, secret: string, now = Date.now()): boolean {
  if (password.length < 12 || secret.length < 32 || token.length > 2000) return false;
  try {
    const packed = Buffer.from(token, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", digest(secret), packed.subarray(0, 12));
    decipher.setAuthTag(packed.subarray(12, 28));
    const data = JSON.parse(Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]).toString("utf8"));
    return data.purpose === "cms-seo" && typeof data.expires === "number" && data.expires > now
      && typeof data.version === "string" && timingSafeEqual(digest(data.version), digest(digest(password).toString("hex")));
  } catch { return false; }
}
