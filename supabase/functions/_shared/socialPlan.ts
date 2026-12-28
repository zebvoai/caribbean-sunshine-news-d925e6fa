export interface SocialPlan { facebook: boolean; twitter: boolean; scheduledFor: string | null }
export const defaultSocialPlan: SocialPlan = { facebook: true, twitter: true, scheduledFor: null };
export function validateSocialPlan(value: unknown): SocialPlan {
  if (!value || typeof value !== "object") throw new Error("Invalid social sharing settings.");
  const v = value as Record<string, unknown>;
  if (typeof v.facebook !== "boolean" || typeof v.twitter !== "boolean") throw new Error("Choose Facebook and Twitter sharing settings.");
  if (v.scheduledFor !== null && (typeof v.scheduledFor !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(v.scheduledFor) || !Number.isFinite(new Date(`${v.scheduledFor}-04:00`).getTime()))) throw new Error("Choose a valid social posting time in Dominica (AST, UTC-4).");
  return { facebook: v.facebook, twitter: v.twitter, scheduledFor: v.scheduledFor as string | null };
}
export function socialPostTiming(plan?: SocialPlan | null, now = new Date()) {
  if (plan?.scheduledFor && new Date(`${plan.scheduledFor}-04:00`).getTime() > now.getTime()) return { scheduledFor: plan.scheduledFor, timezone: "America/Dominica" };
  return { publishNow: true };
}