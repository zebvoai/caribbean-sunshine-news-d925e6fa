import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AI_SESSION_KEY, generateArticleSeo, unlockSeoAi } from "@/lib/seoGenerator";
import type { SeoInput } from "../../supabase/functions/_shared/seoGeneration";

export function useSeoGenerator() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const pending = useRef<{ resolve: (token: string) => void; reject: (error: Error) => void } | null>(null);
  const busy = useRef(false);
  function close() {
    if (verifying) return;
    pending.current?.reject(new Error("Generation cancelled. Your current text has been kept."));
    pending.current = null;
    setPassword(""); setError(""); setOpen(false);
  }
  async function generate(input: SeoInput) {
    if (busy.current) throw new Error("Wait for the current generation to finish.");
    busy.current = true;
    try {
      let token = sessionStorage.getItem(AI_SESSION_KEY);
      if (!token) token = await new Promise<string>((resolve, reject) => {
        pending.current = { resolve, reject }; setError(""); setOpen(true);
      });
      return await generateArticleSeo(input, token);
    } finally { busy.current = false; }
  }
  const accessDialog = (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
      <DialogContent onEscapeKeyDown={(event) => { if (verifying) event.preventDefault(); }} onPointerDownOutside={(event) => { if (verifying) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>Confirm admin access</DialogTitle>
          <DialogDescription>Use your existing CMS admin password. No separate AI password is needed. Access lasts one hour.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={async (event) => {
          event.preventDefault(); setVerifying(true); setError("");
          try {
            const token = await unlockSeoAi(password);
            pending.current?.resolve(token); pending.current = null; setPassword(""); setOpen(false);
          } catch (error) { setError(error instanceof Error ? error.message : "Verification failed."); }
          finally { setVerifying(false); }
        }}>
          <label className="block text-sm font-semibold" htmlFor="seo-admin-password">Admin password</label>
          <Input id="seo-admin-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required disabled={verifying} />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={close} disabled={verifying}>Cancel</Button>
            <Button type="submit" disabled={verifying || !password}>{verifying ? "Verifying…" : "Confirm and generate"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
  return { generate, accessDialog };
}
