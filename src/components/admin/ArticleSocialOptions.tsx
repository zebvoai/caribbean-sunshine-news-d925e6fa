import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defaultSocialPlan, type SocialPlan } from "../../../supabase/functions/_shared/socialPlan";

export { defaultSocialPlan };
export default function ArticleSocialOptions({ value, onChange, facebookLocked = false, twitterLocked = false }: { value: SocialPlan; onChange: (value: SocialPlan) => void; facebookLocked?: boolean; twitterLocked?: boolean }) {
  const locked = facebookLocked || twitterLocked;
  return <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
    <div><h3 className="text-sm font-semibold">Share on social media</h3><p className="mt-1 text-xs text-muted-foreground">Share when the article publishes, or at a later time.</p></div>
    {([['facebook', 'Facebook', facebookLocked], ['twitter', 'Twitter / X', twitterLocked]] as const).map(([key, label, disabled]) => <div key={key} className="flex items-center gap-2"><Checkbox id={`share-${key}`} checked={value[key]} disabled={disabled} onCheckedChange={checked => onChange({ ...value, [key]: checked === true })} /><Label htmlFor={`share-${key}`} className="cursor-pointer text-sm">Share on {label}{disabled && <span className="ml-2 text-xs text-muted-foreground">Already sent or scheduled</span>}</Label></div>)}
    <div><Label htmlFor="social-post-time" className="mb-2 block">Social posting time (optional)</Label><Input id="social-post-time" type="datetime-local" value={value.scheduledFor || ""} disabled={locked || (!value.facebook && !value.twitter)} onChange={e => onChange({ ...value, scheduledFor: e.target.value || null })} /><p className="mt-2 text-xs text-muted-foreground">Dominica time · AST (UTC-4) · America/Dominica</p><p className="mt-1 text-xs text-muted-foreground">Leave empty to share at publication. A later time schedules through Zernio after the article is published.</p></div>
    {locked && <p className="text-xs text-muted-foreground">Manage posts already sent or scheduled in Zernio. Editing this article will not repost them.</p>}
  </div>;
}