import { firmness, PEOPLE } from "../engine/detectors";
import { FIELD, FIELDS } from "../engine/fields";
import { HINDI_PEOPLE } from "../engine/hindi";
import { findQuote, splitClauses } from "../engine/text";
import type { Analysis, FieldId, Point } from "../engine/types";
import type { AiOutput } from "../schema";

/** Dates and money are too costly to get wrong, so only the rules can confirm them. */
const RULES_ONLY: FieldId[] = ["deadline", "budget"];
/** Words that name a thing. AI sometimes calls these vague, and they aren't. */
const PLAIN_NOUN = /^(?:(?:a|an|the|my|our) )?(?:shop|store|website|site|web ?page|app|system|platform|business|company|startup|studio|clinic|school|restaurant|cafe|bakery|customers?|users?|members?|clients?|products?|menu|photos?|budget|deadline)$/i;
/** Audience words beyond the ones the rules look for. */
const AUDIENCE = /\b(?:people|users?|everyone|anyone|kids?|child(?:ren)?|teen(?:ager)?s?|adults?|m[ae]n|wom[ae]n|mothers?|mums?|moms?|dads?|fathers?|famil(?:y|ies)|couples?|brides?|seniors?|elderly|owners?|professionals?|freelancers?|founders?|farmers?|drivers?|players?|fans?|readers?|learners?|travell?ers?|tourists?|residents?|locals?|beginners?|collectors?|lovers|enthusiasts?|businesses|companies|schools|startups|shops)\b/i;
/** Fields that hold many separate items, where AI may add ones the rules missed. */
const LISTS: FieldId[] = ["features", "integrations"];

/**
 * The code check. AI output is treated as a suggestion:
 * - a quote that isn't in the request word for word is dropped and the item is Unclear
 * - a quote that sits in a tentative or negative clause is Unclear
 * - the brief gets the client's own words, never the AI's paraphrase
 * - AI can add to what the rules found but can't overrule it
 */
export function mergeAi(base: Analysis, ai: AiOutput): Analysis {
  const clauses = splitClauses(base.request);
  const points = [...base.points];
  const overlaps = (start: number, length: number, field: FieldId) =>
    points.some((p) => p.field === field && p.quote && p.start !== undefined && start < p.start + p.quote.length && start + length > p.start);

  ai.points.forEach((item, i) => {
    const existing = points.filter((p) => p.field === item.field);
    const untouched = existing.every((p) => p.status === "missing");
    if (!untouched && !LISTS.includes(item.field)) return;

    const start = findQuote(base.request, item.quote);
    const proven = start !== -1;
    if (proven && overlaps(start, item.quote.length, item.field)) return;

    // "An online store for shoes" doesn't say who will buy them.
    if (proven && item.field === "audience" && !PEOPLE.test(item.quote) && !AUDIENCE.test(item.quote) && !HINDI_PEOPLE.test(item.quote)) return;

    let status: Point["status"] = proven ? item.status : "unclear";
    let note = proven ? item.note || "Found by AI and checked against the request." : "Suggested by AI, but no matching wording was found in the request.";
    if (proven && status === "confirmed") {
      const touched = clauses.filter((c) => start < c.end && start + item.quote.length > c.start);
      const soft = touched.find((c) => {
        const f = firmness(c, Math.max(0, start - c.start));
        return c.hedged || c.current || f.excluded || (f.status === "unclear" && c.intent);
      });
      if (RULES_ONLY.includes(item.field)) { status = "unclear"; note = "Needs an exact figure or date before it can be confirmed."; }
      else if (soft) { status = "unclear"; note = "The wording around this is tentative or negative."; }
    }
    const point: Point = {
      id: `p-ai-${i}`, field: item.field,
      label: LISTS.includes(item.field) ? item.label : FIELD[item.field].label,
      status, detail: status === "confirmed" ? item.quote : "",
      ...(proven ? { quote: item.quote, start } : {}), note, source: "ai",
    };
    // Replace the "not mentioned" placeholder with the new finding.
    const gap = untouched ? points.findIndex((p) => p.field === item.field && p.status === "missing") : -1;
    if (gap !== -1) points.splice(gap, 1, point);
    else points.push(point);
  });

  const vague = [...base.vague];
  ai.vague.forEach((v, i) => {
    const start = findQuote(base.request, v.quote);
    if (start === -1 || PLAIN_NOUN.test(v.quote.trim())) return;
    if (vague.some((o) => start < o.start + o.quote.length && start + v.quote.length > o.start)) return;
    vague.push({ id: `v-ai-${i}`, quote: v.quote, start, why: v.why });
  });

  const order = new Map(FIELDS.map((f, i) => [f.id, i]));
  return {
    request: base.request,
    points: points.sort((a, b) => order.get(a.field)! - order.get(b.field)!),
    vague: vague.sort((a, b) => a.start - b.start),
    engine: "rules+ai",
  };
}
