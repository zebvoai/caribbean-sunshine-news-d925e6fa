/** Scheduled stories whose time has come. Stories in the Recycle Bin (deletedAt set) are never published. */
export function dueScheduledFilter(now: Date) {
  return { status: "scheduled", scheduledFor: { $lte: now }, deletedAt: null };
}
