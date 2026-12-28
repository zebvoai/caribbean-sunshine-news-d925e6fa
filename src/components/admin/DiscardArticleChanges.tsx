import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Undo2 } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export default function DiscardArticleChanges({ disabled = false }: { disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return <>
    <button type="button" disabled={disabled} onClick={() => setOpen(true)} className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-60"><Undo2 className="h-4 w-4" />Discard Changes</button>
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle><AlertDialogDescription>Your unsaved edits will be lost. Any previously saved article stays unchanged.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Keep Editing</AlertDialogCancel><AlertDialogAction onClick={() => navigate("/admin/articles")} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Discard Changes</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}