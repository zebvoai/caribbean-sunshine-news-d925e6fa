import { useRef } from "react";
import { generateArticleSeo } from "@/lib/seoGenerator";
import type { SeoInput } from "../../supabase/functions/_shared/seoGeneration";

export function useSeoGenerator() {
  const busy = useRef(new Set<string>());

  async function generate(input: SeoInput) {
    const field = input.field || "title";
    if (busy.current.has(field)) throw new Error("Wait for this field's generation to finish.");
    busy.current.add(field);
    try {
      // The server session is obtained or renewed automatically; editors never sign in again for this.
      return await generateArticleSeo(input);
    } finally {
      busy.current.delete(field);
    }
  }

  return { generate };
}
