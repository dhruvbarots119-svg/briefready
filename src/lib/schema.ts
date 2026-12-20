import { z } from "zod";

export const MAX_REQUEST = 5000;

export const requestSchema = z.object({
  request: z
    .string()
    .max(MAX_REQUEST, `Keep the request under ${MAX_REQUEST.toLocaleString("en-IN")} characters.`)
    .refine((s) => /[\p{L}\p{N}]/u.test(s), "Paste a request first, then review it."),
});

const status = z.enum(["confirmed", "unclear", "missing"]);
const field = z.enum([
  "project", "goal", "audience", "pages", "features", "exclusions", "payments",
  "integrations", "content", "design", "hosting", "deadline", "budget", "done", "decider",
]);

export const analysisSchema = z.object({
  request: z.string(),
  points: z.array(z.object({
    id: z.string(), field, label: z.string(), status, detail: z.string(),
    quote: z.string().optional(), start: z.number().optional(), note: z.string(),
    source: z.enum(["rules", "ai", "user"]),
  })),
  vague: z.array(z.object({ id: z.string(), quote: z.string(), start: z.number(), why: z.string() })),
  engine: z.enum(["rules", "rules+ai"]),
});

/** What Gemini may return. Anything else is rejected and the rules result is used. */
export const aiSchema = z.object({
  points: z.array(z.object({
    field: field.exclude(["exclusions"]),
    label: z.string().trim().min(1).max(60),
    status: z.enum(["confirmed", "unclear"]),
    quote: z.string().max(300),
    note: z.string().trim().max(240),
  })).max(30),
  vague: z.array(z.object({
    quote: z.string().min(1).max(60),
    why: z.string().trim().min(1).max(240),
  })).max(20),
});
export type AiOutput = z.infer<typeof aiSchema>;
