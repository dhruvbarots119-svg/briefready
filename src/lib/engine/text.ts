/**
 * Splits a request into sentences and clauses while keeping character offsets,
 * so every quote is a real slice of the original text.
 */
export interface Clause {
  start: number;
  end: number;
  text: string;
  sentence: string;
  /** "maybe", "might", "not sure"... so nothing here can be Confirmed. */
  hedged: boolean;
  /** Describes how things work today rather than what is wanted. */
  current: boolean;
  /** The sentence asks for something ("we want", "must", "let customers"). */
  intent: boolean;
  /** Negation words carried into this clause from earlier in a list. */
  carriedNegation: "" | "exclude" | "other";
}

const HEDGE =
  /\b(maybe|perhaps|possibly|might|may (?:want|need|add|also|be|have)|not (?:yet )?(?:sure|certain|decided|fixed|final(?:ised|ized)?)|unsure|undecided|haven't (?:yet )?decided|thinking (?:of|about)|considering|probably|ideally|if possible|could be|or something|nice to have|(?<!no )later|eventually|in (?:the )?future|some ?day|i think|i guess|tbd|tbc|to be (?:decided|confirmed)|don't know|no idea|whether)\b/i;
const CURRENT =
  /\b(currently|right now|at the moment|presently|at present|nowadays|these days|used to|today (?:we|our|customers|people|they|everyone)|so far|we keep (?:losing|missing|getting))\b/i;
const INTENT =
  /\b(want|wants|wanna|we're after|we are after|looking to|put together|ned|shud|shld|plz|pls|need|needs|needed|should|must|can|able to|let|lets|allow|allows|include|includes|including|add|build|create|make|design|develop|require|required|requires|requirements?|would like|i'd like|we'd like|please|looking for|has to|have to|so that|features?|with|redesign|rebuild|set up|replace|support|supports|will|chahiye|chaiye|banana hai|banwan[aie]|bana do|bana de|banao)\b/i;
const EXCLUDE =
  /\b(no need (?:for|to)|(?:do not|don't|doesn't|does not|won't|will not) (?:need|want|require|include|have to have)|not (?:needed|required|included)|without|skip|exclude|leave out|no (?!idea|way|one|clue|preference|budget|longer|matter|doubt|more|later|less|problem|need|real|proper|fixed|deadline|rush))\b/i;
const NEGATION = /\b(no|not(?! (?:only|just))|never|none|nothing|can't|cannot|don't|doesn't|isn't|aren't|won't|nobody|no one)\b/i;
/** A clause with its own subject or verb starts afresh; a bare list item does not. */
const OWN_SUBJECT =
  /\b(i|we|they|he|she|it|you|customers?|clients?|users?|people|staff|visitors|want|need|should|must|can|please|is|are|will|but|with|also|let|allow|add|include)\b/i;
const BULLET = /^\s*(?:[-*•–]|\d+[.)])\s+/;

/** Same-length normalisation, so offsets still match the original string. */
export function normalise(text: string): string {
  return text.replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"').replace(/[\u00a0\t]/g, " ");
}

export function splitSentences(text: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let start = 0;
  const push = (end: number) => {
    let s = start;
    let e = end;
    while (s < e && /\s/.test(text[s])) s++;
    while (e > s && /\s/.test(text[e - 1])) e--;
    if (e > s) out.push({ start: s, end: e });
    start = end;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\n") push(i + 1);
    else if (/[.!?]/.test(c)) {
      while (i + 1 < text.length && /[.!?)"]/.test(text[i + 1])) i++;
      if (i + 1 < text.length && !/\s/.test(text[i + 1])) continue; // 1.5, site.com
      const before = text.slice(Math.max(start, i - 8), i);
      const next = text.slice(i + 1).trimStart()[0] ?? "";
      if (c === "." && /(?:^|[\s(])(?:mr|mrs|ms|dr)$/i.test(before)) continue;
      if (c === "." && /(?:^|[\s(])\d+$/.test(before) && BULLET.test(text.slice(start, i + 2))) continue;
      if (c === "." && /(?:^|[\s(])(?:rs|no|approx|etc|e\.g|i\.e|st|vs)$/i.test(before) && /[a-z\d₹$]/.test(next)) continue;
      push(i + 1);
    }
  }
  push(text.length);
  return out;
}

const CLAUSE_BREAK =
  /,(?!\d)|;|:(?=\s)|\s[-–—]\s|—|[()]|\s+(?=(?:but|however|although|though|because|so that|whereas|while)\b)|\s+(?=and (?:we|i|they|it|the|want|need|would|customers|people|you|my|our|also|must|should)\b)/gi;

export function splitClauses(request: string): Clause[] {
  const text = normalise(request);
  const clauses: Clause[] = [];
  let listIntent = false;

  for (const s of splitSentences(text)) {
    const sentence = text.slice(s.start, s.end);
    const isBullet = BULLET.test(sentence);
    const isQuestion =
      /\?["')]*$/.test(sentence) &&
      !/\b(?:can|could|would|will) (?:you|we|u)\b|\bplease\b/i.test(sentence);
    const intent: boolean = INTENT.test(sentence) || (isBullet && listIntent);
    if (!isBullet) listIntent = intent || /:$/.test(sentence);

    let pos = s.start;
    const bounds: [number, number][] = [];
    for (const m of sentence.matchAll(CLAUSE_BREAK)) {
      bounds.push([pos, s.start + m.index]);
      pos = s.start + m.index + m[0].length;
    }
    bounds.push([pos, s.end]);

    let prev: Clause | undefined;
    for (const [a, b] of bounds) {
      const t = text.slice(a, b);
      if (!/\w/.test(t)) continue;
      const continues = !!prev && !OWN_SUBJECT.test(t);
      const own = HEDGE.test(t) || isQuestion;
      // "a blog, maybe": a clause that is only a hedge belongs to the one before.
      if (prev && HEDGE.test(t) && t.trim().split(/\s+/).length <= 2) prev.hedged = true;
      const clause: Clause = {
        start: a,
        end: b,
        text: t,
        sentence,
        intent,
        hedged: own || (continues && prev!.hedged),
        current: CURRENT.test(t) || (continues && prev!.current),
        carriedNegation: continues
          ? EXCLUDE.test(prev!.text) ? "exclude" : prev!.carriedNegation
          : "",
      };
      clauses.push(clause);
      prev = clause;
    }
  }
  return clauses;
}

/** Is the phrase at `index` in this clause ruled out, negated, or neither? */
export function negationAt(clause: Clause, index: number): "" | "exclude" | "other" {
  // Only words before the phrase count, and a fresh "and want/can..." resets the scope.
  const before = clause.text.slice(0, index).split(/\band (?=(?:\w+ )?(?:want|need|must|should|can|will)\b)/i).pop()!;
  const after = clause.text.slice(index);
  if (EXCLUDE.test(before) || /\b(?:is|are) not (?:needed|required|included)\b|\bnot (?:needed|required)\b/i.test(after)) return "exclude";
  if (NEGATION.test(before)) return "other";
  return clause.carriedNegation;
}

const TRAILING = /(?:\s+(?:to|the|a|an|and|or|for|with|on|by|of|our|my|in|that|which|is|are|as|we|i|it|so|from|at))+$/i;

/** Grow a match rightwards to a readable phrase, without leaving its clause. */
export function phraseFrom(clause: Clause, index: number, length: number, extraWords = 5): { start: number; quote: string } {
  const rest = clause.text.slice(index + length);
  const tail = rest.match(new RegExp(`^(?:[\\w'-]*)(?:\\s+(?!and\\b|or\\b|then\\b)[\\w₹$%'./@-]+){0,${extraWords}}`))?.[0] ?? "";
  let quote = clause.text.slice(index, index + length) + tail;
  const lead = quote.length - quote.trimStart().length;
  quote = quote.trim().replace(/[\s.,;:!?-]+$/, "");
  const trimmed = quote.replace(TRAILING, "");
  if (trimmed.length >= length - lead) quote = trimmed;
  return { start: clause.start + index + lead, quote };
}

/** The whole clause as a quote, tidied at the edges. */
export function clausePhrase(clause: Clause, from = 0): { start: number; quote: string } {
  const raw = clause.text.slice(from);
  const lead = raw.match(/^(?:\s|[-*•–]\s|\d+[.)]\s|and\s|but\s|because\s)*/i)![0].length;
  return { start: clause.start + from + lead, quote: raw.slice(lead).replace(/[\s.,;:!?]+$/, "") };
}

/** Word-for-word check: the quote must be a whole-word slice of the request. */
export function findQuote(request: string, quote: string | undefined | null): number {
  if (!quote || !/[\p{L}\p{N}]/u.test(quote)) return -1;
  let at = request.indexOf(quote);
  while (at !== -1) {
    const before = at > 0 ? request[at - 1] : " ";
    const after = request[at + quote.length] ?? " ";
    const word = /[\p{L}\p{N}]/u;
    const cutsStart = word.test(before) && word.test(quote[0]);
    const cutsEnd = word.test(after) && word.test(quote[quote.length - 1]);
    if (!cutsStart && !cutsEnd) return at;
    at = request.indexOf(quote, at + 1);
  }
  return -1;
}
