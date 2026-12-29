import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";

/** Notifications are useful after the page is interactive, not needed for its first paint. */
export default function DeferredToasts() {
  return <><Toaster /><Sonner /></>;
}
