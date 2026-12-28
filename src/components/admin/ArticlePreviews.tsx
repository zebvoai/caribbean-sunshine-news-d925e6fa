import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Smartphone, Monitor, Search, MoreHorizontal, ThumbsUp, MessageCircle, Share2, Heart, Repeat2, Bookmark, Globe, ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const platforms = ["Google Search", "Google News", "Facebook", "Twitter / X"];
const GoogleWordmark = () => <span className="text-[26px] font-medium tracking-[-1.5px]" aria-label="Google"><span style={{color:'#4285f4'}}>G</span><span style={{color:'#ea4335'}}>o</span><span style={{color:'#fbbc05'}}>o</span><span style={{color:'#4285f4'}}>g</span><span style={{color:'#34a853'}}>l</span><span style={{color:'#ea4335'}}>e</span></span>;
export default function ArticlePreviews({ title, excerpt, slug, image, live = false, breaking = false }: { title: string; excerpt: string; slug: string; image?: string; live?: boolean; breaking?: boolean }) {
  const [platform, setPlatform] = useState(0);
  const [device, setDevice] = useState("phone");
  const phone = device === "phone";
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const frameWidth = phone ? 390 : 800;
  const scale = size.width ? Math.min(1, size.width / frameWidth) : 1;
  useEffect(() => {
    if (!stage.current || !frame.current) return;
    const measure = () => setSize({ width: stage.current?.clientWidth || 0, height: frame.current?.offsetHeight || 0 });
    const observer = new ResizeObserver(measure);
    observer.observe(stage.current);
    observer.observe(frame.current);
    measure();
    return () => observer.disconnect();
  }, [device]);
  const headline = title || "Your article headline";
  const description = excerpt || "Add an article description to preview the summary readers may see.";
  const path = `${live ? "live" : "news"}/${slug || "article-slug"}`;
  const photo = <div className="flex aspect-[1.91/1] items-center justify-center overflow-hidden bg-[#f0f2f5]">{image ? <img src={image} alt="Article cover preview" className="h-full w-full object-cover" /> : <div className="flex flex-col items-center gap-2 text-[#65676b]"><ImageIcon className="h-7 w-7" /><span className="text-xs">Add a cover image</span></div>}</div>;
  const publisher = <div className="flex min-w-0 items-center gap-2"><img src="/favicon.svg" alt="" className="h-7 w-7 rounded-full" /><div className="min-w-0"><p className="text-sm leading-5 text-[#202124]">Dominica News</p><p className="truncate text-xs leading-4 text-[#4d5156]">https://dominicanews.dm › {live ? 'live' : 'news'}</p></div><MoreHorizontal className="ml-auto h-4 w-4 shrink-0 text-[#5f6368]" /></div>;
  return <div className="space-y-4">
    <div className="mx-auto flex max-w-[600px] items-center justify-between gap-3">
      <Button type="button" variant="outline" size="icon" aria-label="Previous preview" onClick={() => setPlatform((platform + 3) % 4)}><ArrowLeft className="h-4 w-4" /></Button>
      <p aria-live="polite" className="text-center text-sm font-semibold">{platforms[platform]}<span className="block text-xs font-normal text-muted-foreground">{platform + 1} of 4</span></p>
      <Button type="button" variant="outline" size="icon" aria-label="Next preview" onClick={() => setPlatform((platform + 1) % 4)}><ArrowRight className="h-4 w-4" /></Button>
    </div>
    <ToggleGroup type="single" value={device} onValueChange={value => value && setDevice(value)} variant="outline" className="mx-auto w-full max-w-[600px]" aria-label="Preview device">
      <ToggleGroupItem value="phone" aria-label="Phone preview" className="flex-1 gap-2"><Smartphone className="h-4 w-4" />Phone</ToggleGroupItem>
      <ToggleGroupItem value="computer" aria-label="Computer preview" className="flex-1 gap-2"><Monitor className="h-4 w-4" />Computer</ToggleGroupItem>
    </ToggleGroup>
    <div className="min-w-0 rounded-xl bg-muted/40 p-2">
      <div ref={stage} data-testid="preview-stage" className="relative w-full overflow-hidden" style={{ height: size.height ? size.height * scale : undefined }}>
      <div ref={frame} className={`absolute left-0 top-0 overflow-hidden border border-[#dadce0] bg-white text-[#202124] shadow-sm ${phone ? 'rounded-[20px]' : 'rounded-lg'}`} style={{fontFamily:'Arial, Helvetica, sans-serif', width: frameWidth, transform: `scale(${scale})`, transformOrigin: 'top left', marginLeft: Math.max(0, (size.width - frameWidth * scale) / 2)}}>
        <div className="flex h-9 items-center justify-between border-b border-[#e8eaed] bg-[#f8f9fa] px-4 text-[11px] text-[#5f6368]">{phone ? <><span>9:41</span><span className="rounded-full bg-white px-6 py-1">{platform < 2 ? 'google.com' : platform === 2 ? 'facebook.com' : 'x.com'}</span><span>•••</span></> : <><span className="tracking-[4px]">● ● ●</span><span>{platform < 2 ? 'google.com' : platform === 2 ? 'facebook.com' : 'x.com'}</span><span>＋</span></>}</div>
        <div aria-label={`${platforms[platform]} ${device} mockup`}>
          {platform === 0 && <>
            <div className={`border-b border-[#ebebeb] px-4 pt-4 ${phone ? '' : 'flex items-start gap-7 px-7'}`}><div className={phone ? 'mb-3 text-center' : 'pt-1'}><GoogleWordmark /></div><div className="flex-1"><div className="flex items-center gap-3 rounded-full border border-[#dfe1e5] px-4 py-3 text-sm shadow-sm"><Search className="h-4 w-4 text-[#9aa0a6]"/><span className="truncate">{title || 'Dominica news'}</span></div><div className="mt-4 flex gap-5 text-[13px] text-[#5f6368]"><span className="border-b-2 border-[#1a73e8] pb-3 text-[#1a73e8]">All</span><span>News</span><span>Images</span><span>Videos</span><span>More</span></div></div></div>
            <div className={`py-6 ${phone ? 'px-4' : 'max-w-[730px] pl-[125px] pr-8'}`}>{publisher}<p className="mt-3 text-[20px] leading-[1.3] text-[#1a0dab]">{headline}</p><p className="mt-2 text-sm leading-[1.58] text-[#4d5156]">{description}</p><span className="mt-4 block text-[11px] text-[#70757a]">Search result preview</span></div>
          </>}
          {platform === 1 && <>
            <div className="flex items-center justify-between border-b border-[#dadce0] px-4 py-3"><div className="flex items-center gap-2"><GoogleWordmark /><span className="text-[23px] text-[#5f6368]">News</span></div><Search className="h-5 w-5 text-[#5f6368]" /></div>
            <div className="border-b border-[#dadce0] px-5 py-3 text-[13px] text-[#1a73e8]">For you <span className="ml-5 text-[#5f6368]">Following</span></div>
            <div className={`p-5 ${phone ? '' : 'mx-auto max-w-[760px] py-8'}`}><h3 style={{fontFamily:"Arial, Helvetica, sans-serif"}} className="mb-4 text-[22px] font-normal text-[#202124]">Your briefing</h3><p className="mb-4 text-[15px] text-[#1a73e8]">Top stories</p><div className="rounded-2xl border border-[#dadce0] p-4"><div className="mb-3 flex items-center gap-2"><img src="/favicon.svg" alt="" className="h-4 w-4"/><span className="text-xs font-medium">Dominica News</span><MoreHorizontal className="ml-auto h-4 w-4 text-[#5f6368]"/></div><div className="flex items-start gap-4"><div className="min-w-0 flex-1"><p className={`${phone ? 'text-[18px]' : 'text-[22px]'} leading-[1.35]`}>{headline}</p><p className="mt-3 text-xs text-[#5f6368]">Just now{live && <span className="ml-2 text-[#d93025]">LIVE</span>}</p></div>{image && <img src={image} alt="Article cover preview" className={`${phone ? 'h-[90px] w-[90px]' : 'h-[120px] w-[160px]'} shrink-0 rounded-lg object-cover`}/>}</div><div className="mt-5 border-t border-[#e8eaed] pt-3 text-xs text-[#1a73e8]">Full coverage</div></div></div>
          </>}
          {platform === 2 && <div className={phone ? '' : 'bg-[#f0f2f5] px-12 py-7'}><div className="mx-auto max-w-[540px] overflow-hidden rounded-lg bg-white"><div className="flex items-center gap-3 p-4"><img src="/favicon.svg" alt="" className="h-10 w-10 rounded-full"/><div><p className="text-[15px] font-semibold text-[#050505]">Dominica News</p><p className="flex items-center gap-1 text-xs text-[#65676b]">Just now · <Globe className="h-3 w-3"/></p></div><MoreHorizontal className="ml-auto h-5 w-5 text-[#65676b]"/></div><div><div aria-label="Facebook post caption" className="space-y-3 px-4 pb-4 text-[15px] leading-5 text-[#050505]"><p>{breaking ? "BREAKING: " : ""}{headline}</p>{excerpt && <p>{excerpt}</p>}<p className="break-words">Read more: https://dominicanews.dm/{path}</p></div>{photo}<div className="border-y border-[#dddfe2] bg-[#f0f2f5] px-4 py-3"><p className="text-xs uppercase text-[#65676b]">dominicanews.dm</p><p className="mt-1 line-clamp-2 text-[17px] font-semibold leading-[1.3] text-[#050505]">{headline}</p><p className="mt-1 line-clamp-1 text-sm text-[#65676b]">{description}</p></div></div><div className="mx-3 flex justify-around py-3 text-[13px] font-semibold text-[#65676b]"><span className="flex items-center gap-2"><ThumbsUp className="h-4 w-4"/>Like</span><span className="flex items-center gap-2"><MessageCircle className="h-4 w-4"/>Comment</span><span className="flex items-center gap-2"><Share2 className="h-4 w-4"/>Share</span></div></div></div>}
          {platform === 3 && <div className={`mx-auto max-w-[600px] ${phone ? 'p-3' : 'border-x border-[#eff3f4] p-5'}`}><div className="flex gap-3"><img src="/favicon.svg" alt="" className="h-10 w-10 shrink-0 rounded-full"/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-1 text-[14px]"><span className="font-bold text-[#0f1419]">Dominica News</span><span className="text-[#536471]">@Dominicanewsdm · now</span><MoreHorizontal className="ml-auto h-4 w-4 text-[#536471]"/></div><p className="mt-2 text-[15px] leading-5 text-[#0f1419]">{headline}</p><p className="mt-1 break-all text-[15px] leading-5 text-[#1d9bf0]">dominicanews.dm/{path}</p><div className="relative mt-3 overflow-hidden rounded-2xl border border-[#cfd9de]">{photo}<span className="absolute bottom-2 left-2 right-2 line-clamp-2 w-fit rounded bg-black/70 px-2 py-1 text-[13px] text-white">{headline}</span></div><p className="mt-1 text-[11px] text-[#536471]">From dominicanews.dm</p><div className="mt-4 flex justify-between text-[#536471]"><MessageCircle className="h-4 w-4"/><Repeat2 className="h-4 w-4"/><Heart className="h-4 w-4"/><Bookmark className="h-4 w-4"/><Share2 className="h-4 w-4"/></div></div></div></div>}
        </div>
      </div>
      </div>
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">Preview only—not a live result or post. Uses your current headline, description and cover image. Google may rewrite text; platforms may crop images or change their layouts.</p>
  </div>;
}
