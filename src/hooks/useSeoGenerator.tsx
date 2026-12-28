import { useRef } from "react";
import { AI_SESSION_KEY, generateArticleSeo, SeoGenerationError } from "@/lib/seoGenerator";
import type { SeoInput } from "../../supabase/functions/_shared/seoGeneration";

export function useSeoGenerator() {
  const busy = useRef(new Set<string>());

  async function generate(input: SeoInput) {
    const field = input.field || "title";
    if (busy.current.has(field)) throw new Error("Wait for this field's generation to finish.");
    busy.current.add(field);
    try {
      const token = sessionStorage.getItem(AI_SESSION_KEY);
      if (!token) throw new Error("Your AI sign-in is missing or expired. Sign out and back in once, then Auto-generate will work directly. Your current text has been kept.");
      return await generateArticleSeo(input, token);
    } catch (error) {
      if (error instanceof SeoGenerationError && error.code === "auth_required") {
        throw new Error("Your AI sign-in has expired. Sign out and back in, then try again. Your current text has been kept.");
      }
      throw error;
    } finally {
      busy.current.delete(field);
    }
  }

  return { generate };
}
