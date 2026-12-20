import { analyzeRequest } from "./analyze";
import { FIELD, FIELDS } from "./fields";
import type { FieldId, Point, Question } from "./types";
import { findVagueTerms } from "./vague";

/** What one pasted reply changed. Labels are for showing to the user. */
export interface Reading { points: Point[]; settled: string[]; unclear: string[]; loose: string[] }
type Verdict = { status: "confirmed" | "unclear"; detail: string; note: string };

const NUMBERED = /^\s*(?:q|a|ans|answer)?\.?\s*(\d{1,2})\s*[.):-]\s+(\S.*)$/i;
const CHATTER = /^(?:hi|hii+|hello|hey|thanks?|thank you|ok(?:ay)?|sure|great|here (?:you go|are)|regards|best|cheers)\b[^\d]{0,40}$/i;
const UNDECIDED = /\b(?:not (?:yet )?(?:sure|decided|certain|fixed)|no idea|no clue|don'?t know|haven'?t (?:yet )?(?:decided|thought)|tbd|tbc|let you know|get back to you|will (?:check|confirm|think|ask|decide)|need to (?:check|think|ask)|maybe|perhaps|probably|up to you|you decide|whatever)\b|\?\s*$/i;

/** Pair each answer with the question it belongs to, or null if the reply is ordinary prose. */
function pairUp(reply: string, asked: Question[]): { pairs: { question: Question; text: string }[]; rest: string } | null {
  const lines = reply.split(/\r?\n/);
  const pairs: { question: Question; text: string }[] = [], rest: string[] = [];
  let last = 0, ordered = true;
  for (const line of lines) {
    const m = NUMBERED.exec(line);
    if (m) {
      const n = Number(m[1]);
      if (n <= last || n > asked.length) { ordered = false; break; }
      last = n;
      pairs.push({ question: asked[n - 1], text: m[2].trim() });
    } else if (pairs.length && line.trim() && !CHATTER.test(line.trim())) pairs[pairs.length - 1].text += ` ${line.trim()}`;
    else if (line.trim()) rest.push(line);
  }
  if (ordered && (pairs.length > 1 || (pairs.length === 1 && !rest.length))) return { pairs, rest: rest.join("\n") };

  // No numbers, but exactly one line for each question, in the same order.
  const plain = lines.map((l) => l.trim()).filter((l) => l && !CHATTER.test(l));
  if (plain.length > 1 && plain.length === asked.length) return { pairs: plain.map((text, i) => ({ question: asked[i], text })), rest: "" };
  return null;
}

/** An answer only counts as settled if it really settles the question. */
function judge(field: FieldId, text: string): Verdict {
  const detail = text.replace(/[\s.]+$/, "");
  const open = (note: string): Verdict => ({ status: "unclear", detail: "", note });
  if (UNDECIDED.test(text.replace(/’/g, "'"))) return open("They haven’t decided yet.");
  if (/^no(?:pe|ne)?\b/i.test(detail) && detail.split(/\s+/).length <= 4) {
    if (field === "payments") return { status: "confirmed", detail: "No online payments", note: "Answered by the client." };
    if (field === "integrations") return { status: "confirmed", detail: "None", note: "Answered by the client." };
  }
  if (/^(?:yes|yeah|yep|no|nope|ok(?:ay)?)$/i.test(detail)) return open("A yes or no on its own doesn’t settle this.");
  if (field === "deadline" || field === "budget") {
    const sentence = field === "deadline" ? `We need it live by ${detail.replace(/^(?:by|before|on)\s+/i, "")}.` : `Our budget is ${detail}.`;
    const found = analyzeRequest(sentence).points.find((p) => p.field === field && p.status !== "missing");
    if (found?.status === "confirmed") return { status: "confirmed", detail: field === "deadline" ? found.detail : detail, note: "Answered by the client." };
    if (found) return open(found.note);
    if (field === "budget" && /\d{4}|\d,\d{3}|\d\s*(?:k|lakh|lac)/i.test(detail)) return { status: "confirmed", detail, note: "Answered by the client." };
    return open(field === "deadline" ? "Still no calendar date." : "Still no figure.");
  }
  if (field === "design" && findVagueTerms(detail).length && !/https?:|www\.|\.\w{2,}\b|\blike\b/i.test(detail)) return open("Still style words, with no example to look at.");
  return { status: "confirmed", detail, note: "Answered by the client." };
}

/** Sort a client's whole reply into the open points. Nothing is guessed: what can't be placed is handed back. */
export function readReply(reply: string, asked: Question[], before: Point[], round = 1): Reading {
  let points = [...before];
  const settled = new Set<string>(), unclear = new Set<string>(), loose: string[] = [];

  const put = (field: FieldId, label: string, v: Verdict, quote: string) => {
    const open = points.filter((p) => p.field === field && p.status !== "confirmed");
    const same = points.some((p) => p.field === field && p.status === "confirmed" && p.detail.toLowerCase() === v.detail.toLowerCase());
    const patch = { status: v.status, detail: v.detail, note: v.note, quote, start: undefined, source: "reply" as const };
    const name = FIELD[field].label;
    if (v.status === "unclear") {
      if (!open.length) return;
      points = points.map((p) => (p === open[0] ? { ...p, ...patch } : p));
      unclear.add(name);
      return;
    }
    if (same) return;
    if (open.length) points = points.flatMap((p) => (p === open[0] ? [{ ...p, ...patch, label: p.label === name ? label : p.label }] : open.includes(p) && p.status === "missing" ? [] : [p]));
    else if (field === "deadline" || field === "budget") points = points.map((p) => (p.field === field ? { ...p, ...patch } : p));
    else if (field === "features" || field === "exclusions" || field === "integrations") points = [...points, { id: `r${round}-${field}-${points.length}`, field, label, ...patch }];
    else return;
    settled.add(name);
  };

  const paired = pairUp(reply, asked);
  for (const { question, text } of paired?.pairs ?? []) {
    if (question.field === "extra") loose.push(text);
    else put(question.field, FIELD[question.field].label, judge(question.field, text), text);
  }
  const prose = paired ? paired.rest : reply;
  if (prose.trim()) {
    const found = analyzeRequest(prose).points.filter((p) => p.quote);
    for (const { id } of FIELDS) for (const p of found.filter((x) => x.field === id)) {
      put(id, p.label, { status: p.status === "confirmed" ? "confirmed" : "unclear", detail: p.detail || (p.status === "confirmed" ? p.label : ""), note: p.status === "confirmed" ? "Answered by the client." : p.note }, p.quote!);
    }
  }
  settled.forEach((s) => unclear.delete(s));
  return { points, settled: [...settled], unclear: [...unclear], loose };
}
