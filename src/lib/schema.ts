import { z } from "zod";

export const MAX_REQUEST = 5000;

/** Words with at least one letter or digit in them. */
export const wordCount = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export const requestSchema = z.object({
  request: z
    .string()
    .max(MAX_REQUEST, `Keep the request under ${MAX_REQUEST.toLocaleString("en-IN")} characters.`)
    .refine((s) => /[\p{L}\p{N}]/u.test(s), "Paste your client’s message first.")
    // "hi" or a single word gives nothing to check, and a full review of it would be noise.
    .refine((s) => !/[\p{L}\p{N}]/u.test(s) || wordCount(s) >= 3, "That’s too short to check. Paste the whole message your client sent you."),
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
    source: z.enum(["rules", "ai", "user", "reply"]),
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

/** A saved project. Anything on the device that doesn't match this is ignored, never trusted. */
const question = z.object({ id: z.string(), field: z.union([field, z.literal("extra")]), text: z.string() });
export const projectSchema = analysisSchema.extend({
  id: z.string().min(1),
  title: z.string(),
  updated: z.number(),
  example: z.boolean(),
  intro: z.string(),
  /** The questions as they were last sent, so "1." in a reply means the right one. */
  asked: z.array(question).optional(),
  waiting: z.boolean(),
  rounds: z.array(z.object({ asked: z.array(question), reply: z.string(), settled: z.array(z.string()), unclear: z.array(z.string()), loose: z.array(z.string()) })),
  whys: z.partialRecord(field, z.string()),
  questions: z.array(question).optional(),
  deliverables: z.array(z.object({ id: z.string(), text: z.string(), resolved: z.boolean(), done: z.boolean().optional() })).optional(),
});
export type Project = z.infer<typeof projectSchema>;
