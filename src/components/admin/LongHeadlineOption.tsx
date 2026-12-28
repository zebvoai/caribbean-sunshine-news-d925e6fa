import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { unlockLongHeadline } from "@/lib/seoGenerator";

export default function LongHeadlineOption({ unlocked, onUnlock }: { unlocked: boolean; onUnlock: () => void }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const close = (value: boolean) => { setOpen(value); setPassword(""); setError(""); };
  const verify = async () => {
    setBusy(true); setError("");
    try { await unlockLongHeadline(password); onUnlock(); close(false); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not verify the password."); }
    finally { setBusy(false); }
  };
  return <>
    {unlocked ? <p className="mt-2 text-xs text-primary">Long headline enabled for this article · up to 200 characters. Search titles remain limited to 60.</p> : <button type="button" onClick={() => close(true)} className="mt-2 text-xs font-semibold text-primary underline underline-offset-4">Need long headline?</button>}
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader><DialogTitle>Enable a long headline</DialogTitle><DialogDescription>Enter the headline password to allow up to 200 characters for this article only. This does not change other articles.</DialogDescription></DialogHeader>
        <div className="space-y-2"><Label htmlFor="headline-password">Headline password</Label><Input id="headline-password" type="password" autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (!busy && password) void verify(); } }} />{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</div>
        <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => close(false)}>Cancel</Button><Button type="button" disabled={busy || !password} onClick={verify}>{busy ? "Verifying…" : "Enable long headline"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
