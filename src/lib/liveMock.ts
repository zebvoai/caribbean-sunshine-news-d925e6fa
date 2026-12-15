import type { MongoLiveUpdate, LiveBlogEntry } from "@/lib/mongoApi";

/** Sample live coverage, shown only in preview so the layout can be reviewed. All content is made up. */
export const SAMPLE_LIVE_SLUG = "sample-live-coverage";

const STAGE = "/__l5e/assets-v1/73872cd2-1ef4-4c96-9e27-bce9cdac1766/live-sample-stage.jpg";
const FOOD = "/__l5e/assets-v1/fe6ae5f7-af1c-46e2-8120-b1cca608a2ca/live-sample-food.jpg";

type Draft = Omit<LiveBlogEntry, "id" | "created_at" | "image_alt" | "author_name" | "is_pinned" | "image_url"> & {
  minutesAgo: number;
  image_url?: string;
  image_alt?: string;
  is_pinned?: boolean;
};

const DRAFTS: Draft[] = [
  {
    minutesAgo: 4,
    label: "breaking",
    title: "Headline act takes the stage to a full stadium",
    content:
      "<p>The night's headline act has just walked on, and the stands are on their feet.</p><p>Organisers say the gates were closed to new arrivals shortly before the set began because the venue had reached capacity.</p>",
  },
  {
    minutesAgo: 14,
    title: "Food village doing brisk business between sets",
    content:
      "<p>Queues at the food village stretch well past the craft stalls, with grilled fish, bakes and fried plantain the clear favourites.</p><p>\"We prepared for a big night and it is even bigger than that,\" one vendor told our reporter.</p>",
    image_url: FOOD,
    image_alt: "A vendor serves grilled fish, plantain and bakes at a festival food stall",
    image_caption: "A vendor serves a plate at the food village on opening night [Sample photo]",
  },
  {
    minutesAgo: 29,
    label: "developing",
    title: "Shuttle buses delayed on the return route",
    content:
      "<p>Festival-goers heading home early are reporting waits of around 30 minutes for shuttle buses.</p><p>Organisers say extra buses have been sent and are asking patrons to use the marked pick-up points.</p><p>We will update this entry as more information comes in.</p>",
  },
  {
    minutesAgo: 58,
    title: "Local bands open the night with a tribute medley",
    content:
      "<p>Three local bands shared the stage for the opening hour, closing with a medley that had the crowd singing along from the first chorus.</p><p>The second act is expected on stage shortly.</p>",
    image_url: STAGE,
    image_alt: "A band performs on a brightly lit festival stage in front of a large crowd",
    image_caption: "The crowd during the opening set at the stadium [Sample photo]",
  },
  {
    minutesAgo: 75,
    title: "Light showers pass, programme continues on schedule",
    content:
      "<p>A brief shower sent some patrons under the stands, but it has passed and the programme is running to time.</p>",
  },
  {
    minutesAgo: 96,
    is_pinned: true,
    title: "What you need to know tonight",
    content:
      "<ul><li>Gates opened at 6:00 PM AST.</li><li>Clear bags only; no glass bottles or coolers.</li><li>Shuttle buses run from the marked pick-up points until one hour after the final act.</li></ul>",
  },
  {
    minutesAgo: 121,
    title: "Gates open as first patrons arrive",
    content:
      "<p>The gates are open and the first patrons are making their way in. Security checks are moving quickly at all three entrances.</p>",
  },
  {
    minutesAgo: 26 * 60,
    title: "Stage and sound checks completed ahead of opening night",
    content:
      "<p>Crews finished the final stage and sound checks yesterday evening. Organisers said everything was in place for opening night.</p>",
  },
];

export function buildSampleLiveUpdate(now = Date.now()): MongoLiveUpdate {
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
  const entries: LiveBlogEntry[] = DRAFTS.map((d, i) => ({
    id: `sample-${i + 1}`,
    content: d.content,
    title: d.title,
    label: d.label ?? null,
    image_url: d.image_url ?? null,
    image_alt: d.image_alt ?? null,
    image_caption: d.image_caption ?? null,
    author_name: null,
    created_at: at(d.minutesAgo),
    is_pinned: !!d.is_pinned,
  }));
  return {
    id: "sample-live",
    title: "Sample live coverage: festival opening night as it happens",
    slug: SAMPLE_LIVE_SLUG,
    excerpt: "Sample page with made-up updates, to preview how live coverage looks.",
    summary: "",
    cover_image_url: STAGE,
    cover_image_alt: "A band performs on a brightly lit festival stage in front of a large crowd",
    cover_caption: "Opening night at the stadium [Sample photo]",
    key_points: [
      "The headline act is on stage and the stadium is at capacity.",
      "Shuttle buses on the return route are running about 30 minutes late.",
      "A brief shower earlier in the evening did not disrupt the programme.",
      "Food and craft vendors report their busiest opening night in years.",
    ],
    authors: ["Dominica News Staff", "Sample Reporter"],
    is_live: true,
    publication_status: "published",
    published_at: at(26 * 60),
    view_count: 0,
    entries_count: entries.length,
    entries,
    created_at: at(26 * 60),
    updated_at: at(4),
  };
}
