import { FIELD, FIELDS, QUESTION_ORDER } from "./fields";
import type { Analysis, BriefRow, Deliverable, FieldId, Point, Question, Status, VagueFlag } from "./types";

export const TBC = "To be confirmed";

/** A field is settled only if something is confirmed and nothing is left open. */
export function isOpen(points: Point[], field: FieldId): boolean {
  const mine = points.filter((p) => p.field === field);
  return !mine.some((p) => p.status === "confirmed" && p.detail.trim()) || mine.some((p) => p.status !== "confirmed");
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One status per key detail: settled, half-settled or never mentioned. */
export function fieldStatuses(points: Point[]): { field: FieldId; label: string; status: Status }[] {
  return FIELDS.filter((f) => f.essential).map((f) => ({
    field: f.id,
    label: f.label,
    status: !isOpen(points, f.id) ? "confirmed"
      : points.some((p) => p.field === f.id && p.status !== "missing") ? "unclear" : "missing",
  }));
}

/** Built from Confirmed points only. Everything else reads "To be confirmed". */
export function buildBrief(points: Point[]): BriefRow[] {
  const rows: BriefRow[] = [];
  for (const field of FIELDS) {
    const mine = points.filter((p) => p.field === field.id);
    const confirmed = mine.filter((p) => p.status === "confirmed" && p.detail.trim());
    if (!field.essential && !confirmed.length) continue;
    const gaps = confirmed.length
      ? [...new Set(mine.filter((p) => p.status !== "confirmed").map((p) => `${p.label === field.label ? "Anything else" : p.label}: ${TBC}`))]
      : [];
    const values = [...new Set(confirmed.map((p) => capital(p.detail.trim())))];
    rows.push({
      field: field.id,
      label: field.label,
      value: confirmed.length ? [...values, ...gaps].join("\n") : TBC,
      resolved: confirmed.length > 0 && !gaps.length,
    });
  }
  return rows;
}

export function buildDeliverables(points: Point[]): Deliverable[] {
  const confirmed = (f: FieldId) => points.filter((p) => p.field === f && p.status === "confirmed" && p.detail.trim());
  const items: Deliverable[] = [];
  const add = (id: string, text: string, resolved: boolean) => items.push({ id: `d-${id}`, text, resolved });

  const project = confirmed("project");
  add("project", project.length ? project.map((p) => p.detail).join(", ") : `Project type: ${TBC}`, project.length > 0);
  const pages = confirmed("pages");
  add("pages", `Pages: ${pages.length ? pages.map((p) => p.detail).join("; ") : TBC}`, pages.length > 0);
  const features = confirmed("features");
  if (features.length) for (const p of features) add(p.id, p.detail, true);
  else add("features", `Features: ${TBC}`, false);
  const payments = confirmed("payments").filter((p) => !/^no online payments$/i.test(p.detail));
  if (payments.length) add("payments", `Payments: ${payments.map((p) => p.detail).join("; ")}`, true);
  else if (!confirmed("payments").length) add("payments", `Payments: ${TBC}`, false);
  for (const p of confirmed("integrations")) add(p.id, `Connection to ${p.detail}`, true);
  const content = confirmed("content");
  add("content", `Final text, photos and logo: ${isOpen(points, "content") ? TBC : content.map((p) => p.detail).join("; ")}`, !isOpen(points, "content"));
  add("handover", `Hosting and domain set-up: ${isOpen(points, "hosting") ? TBC : confirmed("hosting").map((p) => p.detail).join("; ")}`, !isOpen(points, "hosting"));
  return items;
}

const EXTRAS = [
  "Is there anything you do not want included in this project?",
  "Who will update and maintain this after launch?",
  "If the date and the full scope can't both be met, which matters more?",
  "Who should we contact day to day, and what is the best way to reach them?",
  "How many rounds of changes do you expect before sign-off?",
];
const MIN = 5;
const MAX = 8;

export function buildQuestions(points: Point[], vague: VagueFlag[]): Question[] {
  const out: Question[] = [];
  for (const id of QUESTION_ORDER) {
    const mine = points.filter((p) => p.field === id);
    const unclear = mine.find((p) => p.status === "unclear");
    const missing = mine.find((p) => p.status === "missing");
    if (!unclear && !missing) continue;
    let text = FIELD[id].ask;
    if (unclear?.quote) text = FIELD[id].clarify(unclear.quote);
    else if (missing && mine.some((p) => p.status === "confirmed")) text = partialQuestion(missing.label) ?? text;
    out.push({ id: `q-${id}`, field: id, text });
  }
  // Payments only jump the queue when the request involves buying or booking.
  const trades = points.some((p) => p.field === "features" && /order|sell|book/i.test(p.label)) || points.some((p) => p.field === "payments" && p.status !== "missing");
  if (!trades) {
    const i = out.findIndex((q) => q.field === "payments");
    if (i !== -1) {
      const [q] = out.splice(i, 1);
      const style = out.findIndex((x) => x.field === "design");
      out.splice(style === -1 ? out.length : style, 0, q);
    }
  }
  const style = out.filter((q) => q.field === "design");
  const rest = out.filter((q) => q.field !== "design");
  const term = vague.find((v) => !points.some((p) => p.quote === v.quote));
  if (rest.length + style.length < MIN && term)
    rest.push({ id: "q-vague", field: "extra", text: `You used the word “${term.quote}”. What would you look at to check that we achieved it?` });
  for (let i = 0; rest.length + style.length < MIN && i < EXTRAS.length; i++)
    rest.push({ id: `q-extra-${i}`, field: "extra", text: EXTRAS[i] });
  return [...rest.slice(0, MAX - style.length), ...style];
}

function partialQuestion(label: string): string | undefined {
  return {
    "Website text": "Who will write the text, and by what date?",
    Hosting: "Do you already have hosting? If not, who will set it up and pay for it?",
    Domain: "Do you already own a domain name? If not, who will buy it?",
  }[label];
}

/* --------------------------------------------------------------- markdown */

/** Keep user text on one line and stop it being read as Markdown structure. */
const line = (s: string) => s.replace(/\s*\n\s*/g, "; ").trim();
const cell = (s: string) => line(s).replace(/\|/g, "\\|");

export function briefToMarkdown(rows: BriefRow[], deliverables: (Deliverable & { done?: boolean })[]): string {
  return [
    "## Draft brief", "",
    ...rows.map((r) => `- **${line(r.label)}:** ${line(r.value) || TBC}`), "",
    "## Deliverables", "",
    ...deliverables.filter((d) => d.text.trim()).map((d) => `- [${d.done ? "x" : " "}] ${line(d.text)}`),
  ].join("\n");
}

export function questionsToMarkdown(questions: Question[]): string {
  return questions.filter((q) => q.text.trim()).map((q, i) => `${i + 1}. ${line(q.text)}`).join("\n");
}

export const REPLY_INTRO = "Hi! Thanks for your message. Before I give you a price, I have a few quick questions:";

export const FOLLOW_UP_INTRO = "Thank you, that helps! A few things are still open before I can give you a price:";

/** The finished message a freelancer can paste straight into a chat or email. */
export function replyText(questions: Question[], intro = REPLY_INTRO): string {
  return [intro.trim(), questionsToMarkdown(questions), "Thank you!"].filter(Boolean).join("\n\n");
}

export interface Decision { field: FieldId; label: string; why: string }

export function buildDecisions(points: Point[]): Decision[] {
  return QUESTION_ORDER.filter((f) => FIELD[f].essential && isOpen(points, f)).map((f) => ({ field: f, label: FIELD[f].label, why: FIELD[f].why }));
}

export function allToMarkdown(a: Pick<Analysis, "request" | "points" | "vague">, parts: {
  decisions: Decision[]; questions: Question[]; rows: BriefRow[]; deliverables: (Deliverable & { done?: boolean })[];
}): string {
  const group = (status: Point["status"], title: string) => {
    const mine = a.points.filter((p) => p.status === status);
    if (!mine.length) return [];
    return [`### ${title}`, "", ...mine.map((p) => `- **${line(p.label)}**${p.detail.trim() ? `: ${line(p.detail)}` : ""}${p.quote ? ` (“${line(p.quote)}”)` : ""}. ${line(p.note)}`), ""];
  };
  return [
    "# Project brief review", "",
    "## Original request", "", ...a.request.trim().split("\n").map((l) => `> ${l}`.trimEnd()), "",
    briefToMarkdown(parts.rows, parts.deliverables), "",
    "## Questions for the client", "", questionsToMarkdown(parts.questions), "",
    "## Review", "",
    ...group("confirmed", "Confirmed"), ...group("unclear", "Unclear"), ...group("missing", "Missing"),
    ...(a.vague.length ? ["## Vague terms", "", "| Term | Why it is vague |", "| --- | --- |", ...a.vague.map((v) => `| ${cell(v.quote)} | ${cell(v.why)} |`), ""] : []),
    ...(parts.decisions.length ? ["## Decisions still open", "", ...parts.decisions.map((d) => `- **${line(d.label)}:** ${line(d.why)}`), ""] : []),
  ].join("\n").trimEnd() + "\n";
}
