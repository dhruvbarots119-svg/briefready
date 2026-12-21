import { askGemini } from "./ai/gemini";
import { mergeAi } from "./ai/merge";
import { analyzeRequest } from "./engine/analyze";
import type { Analysis } from "./engine/types";

/** Rules first, always. AI enriches the result only if it answers, in time and in shape. */
export async function reviewRequest(request: string, key = process.env.GEMINI_API_KEY): Promise<Analysis> {
  const base = analyzeRequest(request);
  if (!key) return base;
  try {
    return mergeAi(base, await askGemini(request, key));
  } catch (error) {
    // Name only: never log the client's request or the model's reply.
    // The status line ("Gemini returned 403") holds no client text, so it is safe to log.
    const status = error instanceof Error && /^Gemini returned \d{3}$/.test(error.message) ? ` (${error.message})` : "";
    console.warn("AI layer skipped:", (error instanceof Error ? error.name : "unknown error") + status);
    return base;
  }
}
