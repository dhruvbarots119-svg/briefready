import { fieldStatuses } from "./outputs";
import type { FieldId, Point } from "./types";

/** Everyday names, for people who have never written a brief. */
export const PLAIN: Record<FieldId, string> = {
  project: "what to build", goal: "why they want it", audience: "who it’s for", pages: "which pages",
  features: "what it must do", exclusions: "what’s left out", payments: "online payments", integrations: "other tools to connect",
  content: "who sends the text and photos", design: "the look", hosting: "domain and hosting", deadline: "the deadline",
  budget: "the budget", done: "when it counts as finished", decider: "who gives the final yes",
};

/** The seven questions a client message has to answer, in the order they matter for a price. */
export const GROUPS: { id: string; title: string; fields: FieldId[] }[] = [
  { id: "when", title: "When is it due?", fields: ["deadline"] },
  { id: "money", title: "How much can they spend?", fields: ["budget"] },
  { id: "what", title: "What are you building?", fields: ["project", "goal", "audience"] },
  { id: "scope", title: "What goes in it?", fields: ["pages", "features", "payments", "integrations", "exclusions"] },
  { id: "who", title: "Who provides what?", fields: ["content", "hosting"] },
  { id: "yes", title: "Who signs it off?", fields: ["decider", "done"] },
  { id: "look", title: "What should it look like?", fields: ["design"] },
];

const list = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items[0] ?? "");

export interface Summary {
  /** One sentence: what the client is asking for. */
  wants: string;
  clear: string[];
  unclear: { field: FieldId; quote?: string }[];
  missing: FieldId[];
  /** Nothing in the message could be read as a project detail. */
  empty: boolean;
}

/** What the client was trying to say, in plain words. Built only from what the engine found. */
export function summarize(points: Point[]): Summary {
  const statuses = fieldStatuses(points);
  const firm = (f: FieldId) => points.filter((p) => p.field === f && p.status === "confirmed" && p.detail.trim());
  const project = firm("project").map((p) => p.detail.trim());
  const goal = firm("goal")[0]?.detail.trim();
  const projectQuote = points.find((p) => p.field === "project" && p.status === "unclear")?.quote;
  const wants = project.length
    ? `They want ${list(project.map((p) => (/^(?:an?|the)\s/i.test(p) ? p.toLowerCase() : `${/^[aeiou]/i.test(p) ? "an" : "a"} ${p.toLowerCase()}`)))}${goal ? `, to ${goal.replace(/^to\s+/i, "").toLowerCase()}` : ""}.`
    : projectQuote ? `They want something built (“${projectQuote}”), but not what kind.` : "They didn’t say what they want built.";
  const clear = statuses.filter((s) => s.status === "confirmed" && s.field !== "project")
    .map((s) => `${PLAIN[s.field]}: ${firm(s.field).map((p) => p.detail.trim()).join(", ")}`);
  const unclear = statuses.filter((s) => s.status === "unclear" && s.field !== "project")
    .map((s) => ({ field: s.field, quote: points.find((p) => p.field === s.field && p.status === "unclear" && p.quote)?.quote }));
  const missing = statuses.filter((s) => s.status === "missing" && s.field !== "project").map((s) => s.field);
  return { wants, clear, unclear, missing, empty: !points.some((p) => p.status !== "missing") };
}
