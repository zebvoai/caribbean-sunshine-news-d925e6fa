import { useQuery } from "@tanstack/react-query";
import { mongoApi } from "@/lib/mongoApi";

export const ADMIN_COUNTS_KEY = ["admin-counts"] as const;

/** Small numbers shown beside CMS navigation items: unfinished drafts, queued stories and active live coverage. */
export function useAdminCounts() {
  return useQuery({
    queryKey: ADMIN_COUNTS_KEY,
    queryFn: async () => {
      const [drafts, scheduled, live] = await Promise.all([
        mongoApi.getArticles({ status: "draft", limit: 1000 }),
        mongoApi.getArticles({ status: "scheduled", limit: 1000 }),
        mongoApi.getLiveUpdates(),
      ]);
      return {
        drafts: drafts.length,
        scheduled: scheduled.length,
        live: live.filter((l) => l.is_live).length,
      };
    },
    staleTime: 30 * 1000,
  });
}
