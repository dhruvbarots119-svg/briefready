import * as d from "./detectors";
import { detectHindi } from "./hindi";
import { FIELDS } from "./fields";
import { findQuote, normalise, splitClauses } from "./text";
import type { Analysis, Point } from "./types";
import { findVagueTerms } from "./vague";

const rank = { confirmed: 0, unclear: 1, missing: 2 } as const;

/** One finding per subject, keeping the firmest. Conflicting facts become Unclear. */
function settle(hits: d.Hit[]): d.Hit[] {
  const out: d.Hit[] = [];
  for (const field of FIELDS) {
    const mine = hits.filter((h) => h.field === field.id);
    if (!mine.length) continue;

    // Single-answer fields: two different firm answers contradict each other.
    if (["deadline", "budget", "pages", "payments"].includes(field.id)) {
      const firm = mine.filter((h) => h.status === "confirmed");
      const kinds = new Set(firm.map((h) => h.kind));
      const conflict =
        (field.id === "deadline" || field.id === "budget") ? kinds.size > 1
        : field.id === "payments" ? kinds.has("none") && mine.some((h) => h.kind !== "none")
        : false;
      if (conflict) {
        const seen = new Set<string>();
        for (const h of mine) {
          if (seen.has(h.kind)) continue;
          seen.add(h.kind);
          out.push({ ...h, status: "unclear", detail: "", note: "The request gives conflicting answers." });
        }
        continue;
      }
      if (firm.length) {
        const unique = firm.filter((h, i) => firm.findIndex((o) => o.kind === h.kind) === i);
        out.push(...unique);
        continue;
      }
      // "before the end of March" says more than "ASAP".
      out.push(mine.find((h) => h.kind !== "urgent") ?? mine[0]);
      continue;
    }

    const byKind = new Map<string, d.Hit>();
    for (const h of mine) {
      const seen = byKind.get(h.kind);
      // A conflict found earlier must not be overwritten by a firm mention.
      const conflict = seen?.note.includes("rules it out") || h.note.includes("rules it out");
      if (!seen) byKind.set(h.kind, h);
      else if (conflict) byKind.set(h.kind, h.note.includes("rules it out") ? h : seen);
      else if (rank[h.status] < rank[seen.status]) byKind.set(h.kind, h);
    }
    let kept = [...byKind.values()];
    if (field.id === "content" && kept.some((h) => h.status === "confirmed")) kept = kept.filter((h) => h.status === "confirmed");
    if (field.id === "design" && kept.some((h) => h.status === "confirmed")) kept = kept.filter((h) => h.status === "confirmed");
    if (field.id === "content" && !kept.some((h) => h.status === "confirmed")) kept = kept.slice(0, 1);
    out.push(...kept);
  }
  return out;
}

/** What is still open when only part of a field was answered. */
function gaps(field: string, hits: d.Hit[]): string[] {
  const kinds = hits.filter((h) => h.status === "confirmed").map((h) => h.kind);
  if (field === "content" && kinds.includes("media") && !kinds.includes("text")) return ["Website text"];
  if (field === "hosting" && kinds.length && !kinds.includes("Hosting and domain")) {
    if (!kinds.includes("Hosting")) return ["Hosting"];
    if (!kinds.includes("Domain")) return ["Domain"];
  }
  return [];
}

/** Turn findings into points, proving each quote against the request first. */
export function buildPoints(request: string, hits: d.Hit[]): Point[] {
  const points: Point[] = [];
  for (const field of FIELDS) {
    const mine = hits.filter((h) => h.field === field.id);
    for (const h of mine) {
      const quote = h.quote && h.start !== undefined ? request.slice(h.start, h.start + h.quote.length) : undefined;
      const proven = !!quote && findQuote(request, quote) !== -1;
      const detail = h.detail && h.quote === h.detail && quote ? quote : h.detail;
      points.push({
        id: `p-${field.id}-${points.length}`,
        field: h.field,
        label: h.label,
        status: proven ? h.status : "unclear",
        detail: proven && h.status === "confirmed" ? detail : "",
        ...(proven ? { quote, start: h.start } : {}),
        note: h.note,
        source: "rules",
      });
    }
    const missing = mine.length ? gaps(field.id, mine) : field.essential ? [field.label] : [];
    for (const label of missing) {
      points.push({
        id: `p-${field.id}-${points.length}`, field: field.id, label, status: "missing",
        detail: "", note: "The request doesn't mention this.", source: "rules",
      });
    }
  }
  return points;
}

/** The always-on engine. Pure, synchronous, and safe to run in the browser. */
export function analyzeRequest(request: string): Analysis {
  const text = normalise(request);
  const clauses = splitClauses(request);
  const pages = d.detectPages(text, clauses);
  const pageSpans = pages.filter((h) => h.status === "confirmed").map((h) => [h.start!, h.start! + h.quote!.length]);
  // "a gallery page" in a list of pages is a page, not a second feature.
  const features = d.detectFeatures(clauses).filter((h) =>
    !(/gallery|blog/i.test(h.kind) && pageSpans.some(([a, b]) => h.start! >= a && h.start! < b)));
  const hits = settle([
    ...d.detectProject(clauses),
    ...d.detectGoal(clauses),
    ...d.detectAudience(clauses),
    ...pages,
    ...features,
    ...d.detectPayments(clauses),
    ...d.detectIntegrations(clauses),
    ...d.detectContent(clauses),
    ...d.detectDesign(clauses),
    ...d.detectHosting(clauses),
    ...d.detectDeadline(clauses),
    ...d.detectBudget(clauses),
    ...d.detectDone(clauses),
    ...d.detectDecider(clauses),
    ...detectHindi(text),
  ]);
  return { request, points: buildPoints(request, hits), vague: findVagueTerms(request), engine: "rules" };
}
