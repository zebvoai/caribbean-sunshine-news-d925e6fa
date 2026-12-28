import { describe, expect, it } from "vitest";
import { extractImageUrls } from "../../supabase/functions/backup-images-job/imageUrls";
import { dueScheduledFilter } from "../../supabase/functions/auto-publish/dueFilter";

describe("image backup sources", () => {
  it("collects the cover and body photos once each and skips inline data", () => {
    const body = '<p>Hi</p><img src="https://a.test/1.jpg"><img alt="x" src=\'https://a.test/2.png?x=1&amp;y=2\'><img src="data:image/png;base64,AAA"><img src="https://a.test/1.jpg">';
    expect(extractImageUrls("https://a.test/cover.jpg", body)).toEqual([
      "https://a.test/cover.jpg", "https://a.test/1.jpg", "https://a.test/2.png?x=1&y=2",
    ]);
    expect(extractImageUrls(null, undefined)).toEqual([]);
  });
});

describe("automatic publishing", () => {
  it("never publishes a scheduled story that is in the Recycle Bin", () => {
    const now = new Date("2027-01-01T13:00:00Z");
    expect(dueScheduledFilter(now)).toEqual({ status: "scheduled", scheduledFor: { $lte: now }, deletedAt: null });
  });
});
