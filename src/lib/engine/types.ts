export type Status = "confirmed" | "unclear" | "missing";

export type FieldId =
  | "project"
  | "goal"
  | "audience"
  | "pages"
  | "features"
  | "exclusions"
  | "payments"
  | "integrations"
  | "content"
  | "design"
  | "hosting"
  | "deadline"
  | "budget"
  | "done"
  | "decider";

/** One thing the request does, half does, or does not settle. */
export interface Point {
  id: string;
  field: FieldId;
  label: string;
  status: Status;
  /** The settled (or half-settled) answer. Empty when missing. */
  detail: string;
  /** Exact, word-for-word text from the request. Never paraphrased. */
  quote?: string;
  /** Character offset of the quote in the request. */
  start?: number;
  /** Why this status was given. */
  note: string;
  source: "rules" | "ai" | "user" | "reply";
}

export interface VagueFlag {
  id: string;
  quote: string;
  start: number;
  why: string;
}

export interface Analysis {
  request: string;
  points: Point[];
  vague: VagueFlag[];
  engine: "rules" | "rules+ai";
}

export interface Question {
  id: string;
  field: FieldId | "extra";
  text: string;
}

export interface BriefRow {
  field: FieldId;
  label: string;
  value: string;
  resolved: boolean;
}

export interface Deliverable {
  id: string;
  text: string;
  resolved: boolean;
}
