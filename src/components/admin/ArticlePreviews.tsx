import { useState } from "react";
import { ArrowLeft, ArrowRight, Smartphone, Monitor, Search, MoreHorizontal, ThumbsUp, MessageCircle, Share2, ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const platforms = ["Google Search", "Google News", "Facebook", "Twitter / X"];
export default function ArticlePreviews({ title, excerpt, slug, image, live = false }: { title: string; excerpt: string; slug: string; image?: string; live?: boolean }) {
  const [platform, setPlatform] = useState(0);
  const [device, setDevice] = useState("phone");
  const headline = title || "Your headline appears here";
  const description = excerpt || "Your summary will appear here. Add a clear description to show readers what your story covers.";
  const photo = <div className="flex aspect-[1.91/1] items-center justify-center overflow-hidden bg-muted">{image ? <img src={image} alt="Article cover preview" className="h-full w-full object-cover" /> : <ImageIcon className="h-8 w-8 text-muted-foreground" />}</div>;
  const brand = <div className="flex items-center gap-2"><img src="/favicon.svg" alt="" className="h-8 w-8 rounded-full" /><div><p className="text-xs font-semibold">Dominica News</p><p className="text-[10px] text-muted-foreground">{platform === 3 ? "@Dominicanewsdm · Just now" : "Just now · Public"}</p></div><MoreHorizontal className="ml-auto h-4 w-4 text-muted-foreground" /></div>;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" size="icon" aria-label="Previous preview" onClick={() => setPlatform((platform + 3) % 4)}><ArrowLeft className="h-4 w-4" /></Button>
        <p aria-live="polite" className="text-center text-sm font-semibold">{platforms[platform]}<span className="block text-[10px] font-normal text-muted-foreground">{platform + 1} of 4</span></p>
        <Button type="button" variant="outline" size="icon" aria-label="Next preview" onClick={() => setPlatform((platform + 1) % 4)}><ArrowRight className="h-4 w-4" /></Button>
      </div>
      <ToggleGroup type="single" value={device} onValueChange={value => value && setDevice(value)} variant="outline" className="w-full" aria-label="Preview device">
        <ToggleGroupItem value="phone" aria-label="Phone preview" className="flex-1 gap-2"><Smartphone className="h-4 w-4" />Phone</ToggleGroupItem>
        <ToggleGroupItem value="computer" aria-label="Computer preview" className="flex-1 gap-2"><Monitor className="h-4 w-4" />Computer</ToggleGroupItem>
      </ToggleGroup>
      <div className={`mx-auto overflow-hidden border bg-background shadow-sm ${device === "phone" ? "max-w-[320px] rounded-[24px] border-4 border-border" : "w-full rounded-xl border-border"}`}>
        <div className="flex h-7 items-center justify-center border-b border-border bg-muted/40">{device === "phone" ? <span className="h-1 w-12 rounded-full bg-muted-foreground/30" /> : <span className="text-[9px] text-muted-foreground">{platform < 2 ? "google.com" : platform === 2 ? "facebook.com" : "x.com"}</span>}</div>
        <div className="space-y-3 p-3" aria-label={`${platforms[platform]} ${device} mockup`}>
          {platform < 2 ? <>
            <p className="text-center text-lg font-semibold tracking-tight">Google{platform === 1 && <span className="font-normal text-muted-foreground"> News</span>}</p>
            <div className="flex items-center gap-2 rounded-full border border-border px-3 py-2 text-[10px] text-muted-foreground"><Search className="h-3 w-3" />{platform === 0 ? "Dominica news" : "Top stories"}</div>
            {platform === 0 ? <div className="space-y-1 py-2">
              <div className="mb-2 flex items-center gap-2"><img src="/favicon.svg" alt="" className="h-6 w-6" /><div><p className="text-[11px] font-medium">Dominica News</p><p className="text-[9px] text-muted-foreground">dominicanews.dm › {live ? "live" : "news"} › {slug || "article"}</p></div></div>
              <p className="text-lg leading-snug text-primary">{headline}</p><p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
            </div> : <div className="overflow-hidden rounded-xl border border-border">{photo}<div className="space-y-2 p-3"><p className="text-[10px] font-semibold text-muted-foreground">Dominica News {live ? "· LIVE" : ""}</p><p className="text-base font-semibold leading-snug">{headline}</p><p className="text-xs leading-relaxed text-muted-foreground">{description}</p><p className="text-[10px] text-muted-foreground">Just now · Full coverage</p></div></div>}
          </> : <>
            {brand}
            <p className="text-xs leading-relaxed">{headline}{platform === 3 && <span className="mt-1 block break-all text-primary">dominicanews.dm/{live ? "live" : "news"}/{slug || "article"}</span>}</p>
            <div className="overflow-hidden rounded-xl border border-border">{photo}<div className="space-y-1 bg-muted/30 p-3"><p className="text-[9px] uppercase text-muted-foreground">dominicanews.dm</p><p className="text-sm font-semibold leading-snug">{headline}</p>{platform === 2 && <p className="line-clamp-2 text-xs text-muted-foreground">{description}</p>}</div></div>
            <div className="flex items-center justify-around border-t border-border pt-2 text-[10px] text-muted-foreground"><span className="flex items-center gap-1"><ThumbsUp className="h-3 w-3" />{platform === 2 ? "Like" : "Like"}</span><span className="flex items-center gap-1"><MessageCircle className="h-3 w-3" />{platform === 2 ? "Comment" : "Reply"}</span><span className="flex items-center gap-1"><Share2 className="h-3 w-3" />Share</span></div>
          </>}
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">Illustrative mockups, not live results. Platforms may change text, crop images or show different layouts.</p>
    </div>
  );
}