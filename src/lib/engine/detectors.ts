import { clausePhrase, negationAt, phraseFrom, type Clause } from "./text";
import type { FieldId, Status } from "./types";

/** A raw finding. `kind` groups findings about the same thing. */
export interface Hit {
  field: FieldId;
  kind: string;
  label: string;
  status: Status;
  detail: string;
  quote?: string;
  start?: number;
  note: string;
}

const HEDGED_NOTE = "The wording is tentative, so it isn't a firm requirement yet.";
const CURRENT_NOTE = "Describes how things work today. It isn't clear this is wanted in the new project.";
const NEGATED_NOTE = "Mentioned in a negative sentence, so what is wanted isn't clear.";
const PASSING_NOTE = "Mentioned in passing. The request doesn't clearly ask for it.";

/** Work out how firmly a phrase is stated. */
export function firmness(c: Clause, index: number): { status: Status; note: string; excluded?: boolean } {
  const neg = negationAt(c, index);
  if (c.hedged) return { status: "unclear", note: HEDGED_NOTE };
  if (neg === "exclude") return { status: "confirmed", note: "The request rules this out.", excluded: true };
  if (neg === "other") return { status: "unclear", note: NEGATED_NOTE };
  if (c.current) return { status: "unclear", note: CURRENT_NOTE };
  if (!c.intent) return { status: "unclear", note: PASSING_NOTE };
  return { status: "confirmed", note: "Stated directly in the request." };
}

/* ---------------------------------------------------------------- project */

const KINDS: [string, RegExp][] = [
  ["Mobile app", /\b(?:mobile|android|ios|iphone|phone) apps?\b/i],
  ["CRM", /\bcrm\b/i],
  ["Online store", /\b(?:online (?:store|shop)|e-?commerce (?:site|website|store)?)\b/i],
  ["Landing page", /\blanding page\b/i],
  ["Booking system", /\b(?:booking|appointment|reservation) (?:system|site|website|app|platform)\b/i],
  ["Web app", /\bweb ?(?:app|application|portal)\b/i],
  ["Website", /\b(?:web ?site|web(?:iste|stie|siet)|wesbite|web ?page|portfolio(?= for\b)|(?:ordering|portfolio|company|business|new|modern|simple|an?|our|my) site|site(?= (?:for|where|that|to)\b))\b/i],
];

const EITHER = /\b(?:a )?(?:mobile app|web ?app|website|site|app)\b.{0,12}\bor\b.{0,16}\b(?:website|web|site|app|mobile)\b/i;

export function detectProject(clauses: Clause[]): Hit[] {
  const hits: Hit[] = [];
  const rebuildAll = clauses.some((c) => /\b(?:rebuild|redesign|revamp|replace) it\b/i.test(c.text) && !c.hedged);
  for (const c of clauses) {
    const either = EITHER.exec(c.text);
    if (either) {
      hits.push({ field: "project", kind: "either", label: "Platform", status: "unclear", detail: "", start: c.start + either.index, quote: either[0], note: "Two options are given. The request doesn't choose one." });
      continue;
    }
    for (const [name, re] of KINDS) {
      const m = re.exec(c.text);
      if (!m) continue;
      const f = firmness(c, m.index);
      if (f.excluded) {
        hits.push({ field: "exclusions", kind: name, label: "Out of scope", status: "confirmed", detail: name, ...phraseFrom(c, m.index, m[0].length, 2), note: f.note });
        continue;
      }
      if (hits.some((h) => h.field === "project" && h.status === "confirmed")) continue;
      // Start the quote at the verb ("Build a modern website") when it is close by.
      const verb = /\b(?:build|create|make|design|develop|rebuild|redesign|revamp|replace|need|want)\b(?:[\s\w'-]{0,40})$/i.exec(c.text.slice(0, m.index));
      const from = verb ? verb.index : m.index;
      const to = m.index + m[0].length;
      const rebuild = rebuildAll || (verb && /^(?:rebuild|redesign|revamp|replace)/i.test(verb[0]));
      hits.push({
        field: "project", kind: name, label: "Project type",
        status: f.status,
        detail: rebuild ? `${name} (rebuild)` : name,
        start: c.start + from, quote: c.text.slice(from, to),
        note: f.note,
      });
    }
    if (!hits.some((h) => h.field === "project")) {
      const m = /\b(?:an? |the )?(?:\w+ )?(?:app|platform|system|software|tool|portal)\b/i.exec(c.text);
      const online = /\b(?:online|web) presence\b|\bon(?:to)? the internet\b/i.exec(c.text);
      if (!m && online && c.intent) hits.push({ field: "project", kind: "generic", label: "Project type", status: "unclear", detail: "", start: c.start + online.index, quote: online[0], note: "Wants to be online, but doesn't say what should be built." });
      if (m && c.intent) hits.push({ field: "project", kind: "generic", label: "Project type", status: "unclear", detail: "", start: c.start + m.index, quote: m[0], note: "Doesn't say whether this runs on the web, on phones or both." });
    }
  }
  // A later firm statement beats an earlier loose one.
  const projects = hits.filter((h) => h.field === "project");
  const options = projects.find((h) => h.kind === "either");
  const best = projects.find((h) => h.status === "confirmed") ?? (options ? undefined : projects[0]);
  return [...(best ? [best] : []), ...(options ? [options] : []), ...hits.filter((h) => h.field !== "project")];
}

/* --------------------------------------------------------------- features */

const FEATURES: { name: string; re: RegExp; loose?: boolean }[] = [
  { name: "Online ordering", re: /\b(?:(?:place|take|accept|receive|get|manage) )?(?:online )?(?:pre-?)?order(?:s|ing)?\b(?! (?:to|that|of)\b)/i },
  { name: "Online selling", re: /\b(?:sell\w*\b(?=[^.]{0,50}\b(?:online|website|site|app)\b)|shopping cart|add to cart|checkout|buy\b(?=[^.]{0,30}\bonline\b)|online (?:store|shop)|e-?commerce)/i },
  { name: "Online selling", re: /\bsell(?:ing|s)?\b/i, loose: true },
  { name: "Online booking", re: /\b(?:(?<!\b(?:a|the|my|our|this) )book(?:ings?)?(?! (?:shop|store|club|cover|keeping))|appointments?|reservations?|reserve|(?:grab|pick|choose|secure) a (?:slot|time|seat|table|room))\b/i },
  { name: "Online donations", re: /\b(?:donat(?:e|ions?)|chip in)\b/i },
  { name: "User login", re: /\b(?:log ?-?in|sign ?-?(?:in|up)|user accounts?|(?:customer|member|client) (?:login|accounts?|area|portal)|register an account)\b/i },
  { name: "Contact or enquiry form", re: /\b(?:contact|enquiry|inquiry|quote|lead|feedback) forms?\b/i },
  { name: "Photo gallery", re: /\bgaller(?:y|ies)\b/i },
  { name: "Blog or news", re: /\b(?:blog|news section|articles)\b/i },
  { name: "Search", re: /\bsearch(?:ing)?\b(?! engine)/i },
  { name: "Customer reviews", re: /\b(?:reviews?|testimonials?|ratings?)\b/i },
  { name: "Reminders and notifications", re: /\b(?:reminders?|notifications?|notify|(?:sms|email|whatsapp) alerts?|alerts)\b/i },
  { name: "Dashboard", re: /(?<!admin )\bdashboards?\b/i },
  { name: "Pickup or delivery slot", re: /\b(?:pick-?up|delivery|collection) (?:time|slot|date)s?\b/i },
  { name: "Admin panel", re: /\b(?:admin (?:panel|area|page|dashboard|login)|back ?end|manage (?:the )?(?:products|menu|content|listings))\b/i },
  { name: "Reports and exports", re: /\b(?:reports?|reporting|analytics|export)\b/i },
  { name: "Delivery or order tracking", re: /\b(?:track(?:ing)? (?:(?:the|their|my|an?) )?(?:orders?|deliver\w+|shipments?)|(?:order|delivery) tracking)\b/i },
  { name: "Home delivery", re: /\b(?:home delivery|deliver(?:y|ies) (?:option|slot|address|area)s?|choose (?:a )?delivery|delivery or pickup|pickup or delivery)\b/i },
  { name: "Stock management", re: /\b(?:inventory|stock (?:levels?|management|control|count))\b/i },
  { name: "Contact and lead records", re: /\b(?:(?:manage|track|store|save|add|assign) (?:(?:the|our|all|new|their|customer|sales) ){0,2}(?:contacts|leads|customers|clients|deals|enquiries)|sales pipeline|pipeline)\b/i },
  { name: "Data migration", re: /\b(?:migrat\w+|(?:move|import|transfer) (?:(?:the|our|all|old|existing|customer) ){0,3}(?:data|records|contacts))\b/i },
  { name: "User roles and permissions", re: /\b(?:roles|permissions|access levels?)\b/i },
  { name: "Invoices", re: /\b(?:invoic(?:es?|ing)|billing|gst bills?)\b/i },
  { name: "Cancel or reschedule", re: /\b(?:reschedul\w+|cancel(?:s|ling|lation)?)\b/i },
  { name: "Live chat", re: /\b(?:live chat|chat ?bot|chat support)\b/i },
  { name: "Multiple languages", re: /\b(?:multi-?lingual|multiple languages|(?:in|both) (?:hindi|english|gujarati|marathi|tamil|telugu|bengali|kannada|malayalam|punjabi)(?: and \w+)?)\b/i },
  { name: "Works on mobile", re: /\b(?:mobile[- ](?:friendly|responsive)|responsive|work(?:s|ing)? (?:well )?on (?:mobiles?|phones?))\b/i },
  { name: "Newsletter sign-up", re: /\bnewsletter\b/i },
  { name: "File upload", re: /\bupload(?:s|ing)?\b/i },
  { name: "Map or directions", re: /\b(?:(?:show|with|include) (?:a )?map|directions|location map)\b/i },
];

export function detectFeatures(clauses: Clause[]): Hit[] {
  const hits: Hit[] = [];
  for (const c of clauses) {
    for (const { name, re, loose } of FEATURES) {
      const m = re.exec(c.text);
      if (!m) continue;
      if (loose && hits.some((h) => h.kind === "Online selling")) continue;
      // "a booking system" names the product; it is also the feature, so it counts.
      const f = firmness(c, m.index);
      const whole = clausePhrase(c);
      const phrase = c.hedged && whole.quote.split(/\s+/).length <= 8 ? whole : phraseFrom(c, m.index, m[0].length);
      if (f.excluded) {
        hits.push({ field: "exclusions", kind: name, label: "Out of scope", status: "confirmed", detail: name, ...phrase, note: f.note });
      } else if (loose) {
        hits.push({ field: "features", kind: "Online selling", label: "Online selling", status: "unclear", detail: "", ...phrase, note: "Says what the business sells, not whether people should buy through the site." });
      } else {
        hits.push({ field: "features", kind: name, label: name, status: f.status, detail: name, ...phrase, note: f.note });
      }
    }
  }
  // The same thing both asked for and ruled out is a conflict, not a fact.
  for (const h of hits) {
    if (h.field === "exclusions" && hits.some((o) => o.field === "features" && o.kind === h.kind && o.status === "confirmed")) {
      h.field = "features";
      h.label = h.kind;
      h.status = "unclear";
      h.note = "The request both asks for this and rules it out.";
    }
  }
  return hits;
}

/* ------------------------------------------------------------------ pages */

const NUM = "(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|single)";
const PAGE = "(?:home(?: ?page)?|about(?: us)?|contact(?: us)?|menu|galler(?:y|ies)|services?|products?|shop|pricing|prices|blog|faqs?|portfolio|team|testimonials|bookings?|events|careers|locations?|login|checkout|cart|dashboard)";
const PAGE_LIST = new RegExp(`\\b${PAGE}(?:\\s*(?:,|/|&|\\band\\b|\\+)\\s*(?:and |an? |the )?${PAGE}\\b){1,}(?:\\s+(?:pages?|sections?)\\b)?`, "i");

export function detectPages(request: string, clauses: Clause[]): Hit[] {
  const hits: Hit[] = [];
  const make = (status: Status, at: number, quote: string, detail: string, note: string): Hit =>
    ({ field: "pages", kind: detail || "pages", label: "Pages", status, detail, start: at, quote, note });
  const clauseAt = (i: number) => clauses.find((c) => i >= c.start && i < c.end);

  const list = PAGE_LIST.exec(request);
  if (list) {
    const c = clauseAt(list.index);
    const names = list[0].split(/,|\/|&|\band\b|\+/i).filter((s) => s.trim()).length;
    const saysPages = /pages?|sections?/i.test(list[0]) || /\bpages?\b[^.]{0,20}$/i.test(request.slice(0, list.index));
    if (c && (saysPages || names >= 3)) {
      const headed = /\bpages?\s*:\s*$/i.test(request.slice(0, list.index)) && !c.hedged;
      const f = headed ? { status: "confirmed" as const, note: "The pages are listed by name.", excluded: false } : firmness(c, list.index - c.start);
      if (!f.excluded) hits.push(make(f.status, list.index, list[0], f.status === "confirmed" ? list[0] : "", f.note));
    }
  }
  for (const c of clauses) {
    const loose = /\b(?:(?:a few|some|several|a couple of|multiple|many|around|about|roughly|approximately|up to|at least|at most|no more than|maximum(?: of)?) (?:\w+ )?|\d+\s*(?:-|–|to|or)\s*\d+ )(?:pages?|screens)\b/i.exec(c.text);
    const count = new RegExp(`\\b${NUM}[- ](?:\\w+ )?(?:pages?|screens)\\b`, "i").exec(c.text);
    if (loose) hits.push(make("unclear", c.start + loose.index, loose[0], "", "No exact page count or list of page names."));
    else if (count && !/\blanding\b/i.test(count[0])) {
      const f = firmness(c, count.index);
      if (!f.excluded) hits.push(make(f.status, c.start + count.index, count[0], f.status === "confirmed" ? count[0] : "", f.status === "confirmed" ? "The count is stated." : f.note));
    } else if (!hits.length) {
      const one = new RegExp(`\\b${PAGE} (?:page|section)\\b`, "i").exec(c.text);
      if (one && c.intent && !negationAt(c, one.index)) hits.push(make("unclear", c.start + one.index, one[0], "", "Names one page. It isn't clear whether there are others."));
    }
  }
  return hits;
}

/* --------------------------------------------------------------- deadline */

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DATE = `(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}\\b(?:,? \\d{4}\\b)?|${MONTH} \\d{1,2}(?:st|nd|rd|th)?\\b(?:,? \\d{4}\\b)?)`;
const DATE_RE = new RegExp(`\\b(?:(?:by|before|on|until|no later than) (?:the )?)?(${DATE})`, "i");
const SOFT_DATE = new RegExp(
  `\\b(?:(?:by|before|in|within|around|until|for|during|end of|start of) (?:the )?)+(?:(?:early|mid|late|end of|start of|middle of|next|this) ?-?)*(?:the )?(?:${MONTH}(?: \\d{4})?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|(?:week|month|year|quarter)\\b|diwali|holi|christmas|new year|navratri|eid|pongal|onam|summer|winter|festive season|(?:about |around )?(?:\\d+|a|one|two|three|four|five|six|eight|ten|a few|a couple of)(?:\\s*(?:-|to)\\s*\\d+)? (?:days?|weeks?|months?))\\b|\\bnext (?:week|month|year)\\b`, "i");
const URGENT = /\b(?:asap|as soon as possible|urgent(?:ly)?|right away|immediately|quick(?:ly)?|soon|fast(?= (?:turnaround|delivery of the (?:site|project)))|tight deadline|jaldi|jldi|jald se jald)\b/i;
const FLEXIBLE = /\b(?:(?:timeline|deadline|dates?|timing|schedule)\s+(?:is\s+)?(?:flexible|open|negotiable|tbd|not fixed)|no (?:rush|hurry|fixed (?:deadline|date))|whenever (?:you can|it'?s ready))\b/i;
const HINDI_SPAN = /\b(?:\d+|ek|do|teen|char|chaar) (?:hafte|haftey|hafton|din|dino|mahine|mahina)(?: (?:mein|me|tak))?\b/i;
const DUE = /\b(?:by|before|until|no later than|deadline|due|launch\w*|live|ready|finish\w*|complete\w*|deliver\w*|target|done)\b/i;
const PAST = /\b(?:since|opened|founded|started|established|last)\b/i;
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Flags impossible dates (31 Feb) and 03/04/2027, which reads two ways. */
function dateProblem(date: string): string {
  const slash = /^(\d{1,2})[/.](\d{1,2})[/.]/.exec(date);
  if (slash) {
    const [a, b] = [Number(slash[1]), Number(slash[2])];
    if (a <= 12 && b <= 12 && a !== b) return "This date reads two ways: day first or month first.";
    if (Math.max(a, b) > 31 || Math.min(a, b) > 12 || !a || !b) return "This isn't a real calendar date.";
    return "";
  }
  const iso = /^\d{4}-(\d{2})-(\d{2})$/.exec(date);
  const month = iso ? Number(iso[1]) : "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(new RegExp(MONTH, "i").exec(date)![0].slice(0, 3).toLowerCase()) / 3 + 1;
  const day = iso ? Number(iso[2]) : Number(/\d{1,2}/.exec(date)![0]);
  return !DAYS[month - 1] || day < 1 || day > DAYS[month - 1] ? "This isn't a real calendar date." : "";
}

export function detectDeadline(clauses: Clause[]): Hit[] {
  const hits: Hit[] = [];
  const base = { field: "deadline" as const, label: "Deadline" };
  for (const c of clauses) {
    const exact = DATE_RE.exec(c.text);
    if (exact) {
      const at = { start: c.start + exact.index, quote: exact[0] };
      const date = exact[1];
      const due = DUE.test(c.text);
      if (PAST.test(c.text) && !due) continue;
      const problem = dateProblem(date);
      if (problem) hits.push({ ...base, kind: date, status: "unclear", detail: "", ...at, note: problem });
      else if (!due) hits.push({ ...base, kind: date, status: "unclear", detail: "", ...at, note: "A date is given, but the request doesn't say it is the launch date." });
      else if (c.hedged || negationAt(c, exact.index) === "other" || /\b(?:around|about|roughly)\b/i.test(c.text.slice(0, exact.index)))
        hits.push({ ...base, kind: date, status: "unclear", detail: "", ...at, note: "The date is tentative." });
      else hits.push({ ...base, kind: date.toLowerCase(), status: "confirmed", detail: date, ...at, note: "An exact date is given." });
      continue;
    }
    const soft = SOFT_DATE.exec(c.text);
    if (soft && !(PAST.test(c.text) && !DUE.test(c.text)) && !c.current) {
      const duration = /\b(?:days?|weeks?|months?)\b/i.test(soft[0]) && !/\b(?:next|this|end of)\b/i.test(soft[0]);
      // "reports for the month" is not a schedule, so durations need a cue.
      const cue = c.intent || DUE.test(c.sentence) || /\b(?:next|within)\b/i.test(soft[0]);
      const recurring = /\b(?:every|per|each|reports?)\b/i.test(c.text);
      if (cue && !recurring) hits.push({
        ...base, kind: "soft", status: "unclear", detail: "", start: c.start + soft.index, quote: soft[0].trim(),
        note: duration ? "A duration with no start date, so it doesn't give a calendar date." : "A rough time, not an exact calendar date.",
      });
    }
    const urgent = URGENT.exec(c.text);
    if (urgent) hits.push({ ...base, kind: "urgent", status: "unclear", detail: "", start: c.start + urgent.index, quote: urgent[0], note: "Signals urgency but gives no date." });
    const open = FLEXIBLE.exec(c.text), hindi = HINDI_SPAN.exec(c.text);
    if (open) hits.push({ ...base, kind: "flexible", status: "unclear", detail: "", start: c.start + open.index, quote: open[0], note: "Says the timing is open, so there is no date to plan around." });
    else if (hindi && !soft) hits.push({ ...base, kind: "soft", status: "unclear", detail: "", start: c.start + hindi.index, quote: hindi[0], note: "A duration with no start date, so it doesn't give a calendar date." });
  }
  return hits;
}

/* ----------------------------------------------------------------- budget */

const CUR = "(?:₹|rs\\.?|inr|\\$|usd|£|gbp|€|eur)";
const UNIT = "(?:\\s*(?:k|lakhs?|lacs?|crores?|cr|thousand|grand|million)\\b)?";
const FIG = "\\d[\\d,]*(?:\\.\\d+)?";
const MONEY = new RegExp(
  `(?<![a-z\\d])${CUR}\\s*${FIG}${UNIT}(?:\\s*(?:-|–|to)\\s*${CUR}?\\s*${FIG}${UNIT})?|\\b${FIG}${UNIT}(?:\\s*(?:-|–|to)\\s*${FIG}${UNIT})?\\s*(?:rupees|rupaye|rupay|rupaiya|rs|inr|dollars|usd|pounds|euros)\\b|\\b${FIG}\\s*(?:lakhs?|lacs?|hazaa?r|hajaa?r|grand)\\b`, "i");
const BUDGET_CUE = /\b(?:budget|spend|pay you|can pay|pay up ?to|willing to pay|afford|for the (?:whole |entire )?(?:project|website|site|app|work|job)|set aside|invest|maximum|quote|project cost|total cost|ceiling|go up ?to|stretch to|to play with|to work with)\b/i;
const PRICE_CUE = /\b(?:each|per|every|starting (?:at|from)|starts? (?:at|from)|priced?|prices|sells?|selling|sold|minimum order|orders? (?:above|over|below|under)|revenue|turnover)\b/i;
const CHEAP = /\b(?:cheap(?:ly)?|affordable|inexpensive|low[- ]cost|budget[- ]friendly|reasonabl[ey](?: price[ds]?| cost| rate)?|low budget|tight budget|small budget|limited budget|best price|budget (?:is |'s )?(?:low|tight|small|limited|kam)|kam budget|sasta|saste|sasti|(?:funds?|money) (?:is|are) (?:tight|limited|low)|tight on (?:money|funds)|shoestring)\b/i;
/** "Should not exceed 50,000" is a firm limit, not a negative. */
const LIMIT = /\bnot (?:exceed|cross|more than|go (?:over|above|beyond))\b/i;

export function detectBudget(clauses: Clause[]): Hit[] {
  const hits: Hit[] = [];
  const base = { field: "budget" as const, label: "Budget" };
  for (const c of clauses) {
    const m = MONEY.exec(c.text);
    if (m) {
      const price = PRICE_CUE.test(c.text);
      const cue = BUDGET_CUE.test(c.text);
      if (price && !cue) continue;
      const approx = /\b(?:around|about|roughly|approx(?:imately)?\.?|nearly|something like)\s*$|~\s*$/i.exec(c.text.slice(0, m.index));
      const from = approx ? approx.index : m.index;
      const at = { start: c.start + from, quote: c.text.slice(from, m.index + m[0].length).trim() };
      if (!cue) hits.push({ ...base, kind: m[0], status: "unclear", detail: "", ...at, note: "An amount is given, but the request doesn't say it is the project budget." });
      else if (approx || c.hedged) hits.push({ ...base, kind: m[0], status: "unclear", detail: "", ...at, note: "An approximate figure, not an agreed limit." });
      else if (price || c.current || (negationAt(c, m.index) && !LIMIT.test(c.text))) hits.push({ ...base, kind: m[0], status: "unclear", detail: "", ...at, note: "It isn't clear whether this figure covers the whole project." });
      else hits.push({ ...base, kind: m[0].replace(/\s/g, "").toLowerCase(), status: "confirmed", detail: m[0].trim(), ...at, note: "An amount is stated for the project." });
      continue;
    }
    const bare = /\b(?:budget|can pay|pay up ?to|willing to pay|spend)\b[^.]{0,20}?\b\d[\d,]{2,}k?\b|\b(?:budget|can pay|pay up ?to|willing to pay|spend)\b[^.]{0,12}?\b\d+k\b/i.exec(c.text);
    const open = /\b(?:budget|price|pricing|cost|rate|fees?)s? (?:is |are )?(?:negotiable|flexible|open|tbd|not fixed)\b|\b(?:money|budget|cost) (?:is no object|(?:isn't|is not|is no) (?:an? )?(?:issue|problem|concern))\b/i.exec(c.text);
    const cheap = CHEAP.exec(c.text);
    const word = /\b(?:(?:do not|don['’]t) have (?:a |any )?|no )?(?:fixed )?budget\b/i.exec(c.text);
    if (bare) hits.push({ ...base, kind: "bare", status: "unclear", detail: "", start: c.start + bare.index, quote: bare[0], note: "A number with no currency." });
    else if (open) hits.push({ ...base, kind: "open", status: "unclear", detail: "", start: c.start + open.index, quote: open[0], note: "Says the price is open but gives no figure." });
    else if (cheap) hits.push({ ...base, kind: "cheap", status: "unclear", detail: "", start: c.start + cheap.index, quote: cheap[0], note: "Suggests a low budget but gives no figure." });
    else if (word) hits.push({ ...base, kind: "word", status: "unclear", detail: "", ...phraseFrom(c, word.index, word[0].length, 4), note: "Mentions a budget but gives no figure." });
  }
  return hits;
}

/* --------------------------------------------------------------- payments */

const METHOD = /\b(?:upi|razorpay|stripe|paypal|paytm|phonepe|google pay|gpay|cash on delivery|cod|credit cards?|debit cards?|pay(?:ing)? (?:by|with) (?:(?:their|a|my) )?cards?|card payments?|net ?banking|cashfree|instamojo)\b/i;
const PAY = /\b(?:online payments?|payment gateway|accept payments?|take payments?|payments?(?! (?:terms|schedule|to you))|pay(?!\s+(?:you\b|up ?to\b|around\b|about\b|rs\b|inr\b|[\d₹$]|for (?:this|the (?:website|site|project|work|app))\b))|paid online|deposits?)\b/i;

/** "No payments needed", but not "no payments yet", which is only true for now. */
const NO_PAY = /\b(?:(?:do not|don['’]t) (?:need|want)(?: any)?|no|without(?: any)?) (?:online |card )?payments?(?: gateway)?(?: (?:is |are )?(?:needed|required|necessary))?(?=\s*(?:$|[.,;!?)]|and\b|or\b|because\b|as\b|since\b))/i;

export function detectPayments(clauses: Clause[]): Hit[] {
  const hits: Hit[] = [];
  const base = { field: "payments" as const, label: "Payments" };
  for (const c of clauses) {
    const none = NO_PAY.exec(c.text);
    if (none && !c.hedged && !c.current) {
      hits.push({ ...base, kind: "none", status: "confirmed", detail: "No online payments", start: c.start + none.index, quote: none[0], note: "The request rules this out." });
      continue;
    }
    const method = METHOD.exec(c.text);
    const pay = PAY.exec(c.text);
    if (!method && !pay) continue;
    if (pay && !method && BUDGET_CUE.test(c.text) && MONEY.test(c.text)) continue;
    const index = Math.min(method?.index ?? Infinity, pay?.index ?? Infinity);
    const len = method && method.index === index ? method[0].length : pay![0].length;
    const f = firmness(c, index);
    const phrase = phraseFrom(c, index, len, 6);
    if (f.excluded) hits.push({ ...base, kind: "none", status: "confirmed", detail: "No online payments", ...phrase, note: f.note });
    else if (f.status !== "confirmed") hits.push({ ...base, kind: "pay", status: "unclear", detail: "", ...phrase, note: f.note });
    else if (method) hits.push({ ...base, kind: "method", status: "confirmed", detail: phrase.quote, ...phrase, note: "A payment method is named." });
    else hits.push({ ...base, kind: "generic", status: "unclear", detail: "", ...phrase, note: "Payments are wanted, but no method or provider is named." });
  }
  return hits;
}

/* ----------------------------------------------------------- integrations */

const SYSTEM = /\b(?:whatsapp|google (?:maps|calendar|sheets|analytics|drive|workspace)|excel|tally|zoho|salesforce|hubspot|mailchimp|shopify|wordpress|woocommerce|instagram|facebook|swiggy|zomato|gmail|outlook|slack|quickbooks|xero|notion|trello|calendly|shiprocket|twilio|zapier)\b/gi;
const CONNECT = /\b(?:connect\w*|integrat\w*|sync\w*|link(?:ed|s)?|plug|import|export|send|push|embed|notif\w+|reminders?|through|via|with|on|to|from)\b/i;

export function detectIntegrations(clauses: Clause[]): Hit[] {
  const hits: Hit[] = [];
  for (const c of clauses) {
    for (const m of c.text.matchAll(SYSTEM)) {
      const f = firmness(c, m.index);
      const name = m[0];
      const linked = CONNECT.test(c.text);
      const verb = /\b(?:connect\w*|integrat\w*|sync\w*|link(?:ed|s)?|import|export|send|push|embed)\b[\s\w]{0,30}$/i.exec(c.text.slice(0, m.index));
      const from = verb ? verb.index : m.index;
      const at = phraseFrom(c, from, m.index + name.length - from, 1);
      if (f.excluded) hits.push({ field: "exclusions", kind: name.toLowerCase(), label: "Out of scope", status: "confirmed", detail: `${name} connection`, ...at, note: f.note });
      else {
        const ok = f.status === "confirmed" && linked;
        hits.push({ field: "integrations", kind: name.toLowerCase(), label: "Third-party systems", status: ok ? "confirmed" : "unclear", detail: ok ? name : "", ...at, note: ok ? "The system is named." : f.status === "confirmed" ? "Named, but the request doesn't say how it should connect." : f.note });
      }
    }
    const generic = /\b(?:integrat\w+|connect\w*|sync\w*|link(?:ed)?) (?:it )?(?:with|to) (?:our|the|my|other|existing|all)\b/i.exec(c.text);
    if (generic && !c.text.match(SYSTEM)) hits.push({ field: "integrations", kind: "generic", label: "Third-party systems", status: "unclear", detail: "", ...phraseFrom(c, generic.index, generic[0].length, 4), note: "The system isn't named." });
  }
  return hits;
}

/* ---------------------------------------------------------------- content */

const TEXT_WORD = "(?:content|text|copy|words|wording|descriptions?|write-?ups?|articles)";
const MEDIA_WORD = "(?:photos?|photographs?|images?|pictures?|pics|logo|videos?|branding)";
const SUPPLY = new RegExp(`\\b(?:i|we|you|my \\w+|our (?:\\w+ )?\\w+|[a-z]+)(?:'ll| will| can| shall| must| should| to| would)? (?:also )?(?:provide|supply|send|write|share|give|handle|prepare|create|take)\\b[^.]{0,40}?\\b(?:${TEXT_WORD}|${MEDIA_WORD})\\b(?:,? (?:and |& )?(?:the |all )?(?:${TEXT_WORD}|${MEDIA_WORD})\\b)*`, "i");
const PASSIVE = new RegExp(`\\b(?:${TEXT_WORD}|${MEDIA_WORD})(?:,? (?:and |& )?(?:${TEXT_WORD}|${MEDIA_WORD}))* (?:will be|to be|should be|is) (?:written|provided|supplied|sent|handled|prepared|created|taken) by (?:(?:my|our|the) )?\\w+`, "i");
const HAVE = new RegExp(`\\b(?:(?:i|we) (?:already )?have|(?:${TEXT_WORD}|${MEDIA_WORD}) (?:is|are) (?:all |already )*ready)\\b[^.]{0,40}`, "i");

export function detectContent(clauses: Clause[]): Hit[] {
  const hits: Hit[] = [];
  const base = { field: "content" as const, label: "Content owner" };
  const text = new RegExp(`\\b${TEXT_WORD}\\b`, "i");
  const media = new RegExp(`\\b${MEDIA_WORD}\\b`, "i");
  for (const c of clauses) {
    if (!text.test(c.text) && !media.test(c.text)) continue;
    const m = PASSIVE.exec(c.text) ?? SUPPLY.exec(c.text);
    if (m) {
      const at = { start: c.start + m.index, quote: m[0].trim() };
      const neg = negationAt(c, m.index + m[0].length);
      if (c.hedged || neg || c.current) hits.push({ ...base, kind: "supply", status: "unclear", detail: "", ...at, note: neg ? NEGATED_NOTE : HEDGED_NOTE });
      else {
        const both = text.test(m[0]);
        hits.push({ ...base, kind: both ? "text" : "media", label: both ? "Content owner" : "Photos and logo", status: "confirmed", detail: at.quote, ...at, note: both ? "The request says who supplies it." : "Covers images only. The request doesn't say who writes the text." });
      }
      continue;
    }
    const have = HAVE.exec(c.text);
    const word = text.exec(c.text) ?? media.exec(c.text)!;
    if (have && (text.test(have[0]) || media.test(have[0])))
      hits.push({ ...base, kind: "have", status: "unclear", detail: "", start: c.start + have.index, quote: have[0].trim(), note: "Some material exists, but nobody is named to supply the final version." });
    else if (/\b(?:content|copy|text|photos?|images?|pictures|logo)\b/i.test(word[0]))
      hits.push({ ...base, kind: "mention", status: "unclear", detail: "", ...phraseFrom(c, word.index, word[0].length, 3), note: "Mentioned, but the request doesn't say who supplies it." });
  }
  return hits;
}

/* --------------------------------------------- design, hosting, done, etc. */

const URL_RE = /\b(?:https?:\/\/[^\s,)]+[^\s,).]|(?:www\.)?[a-z0-9-]+\.(?:com|in|co\.in|org|net|io|co|shop|store)\b(?:\/[^\s,)]*)?)/i;
const STYLE = /\b(?:modern|simple|clean|minimal(?:ist)?|beautiful|attractive|professional(?:[- ]looking)?|elegant|sleek|stylish|trendy|eye[- ]catching|premium|nice|classy|cool|stunning)\b/i;

export function detectDesign(clauses: Clause[]): Hit[] {
  const hits: Hit[] = [];
  const base = { field: "design" as const, label: "Design references" };
  for (const c of clauses) {
    const like = /\b(?:similar to|inspired by|looks? like|in the style of|along the lines of|just like|something like|like(?= (?:https?:|www\.|[a-z0-9-]+\.(?:com|in|org|net|io|co)\b))|reference(?: site)?s?|we like|i like|we love|i love)\b/i.exec(c.text);
    const url = URL_RE.exec(c.text);
    const asset = /\b(?:figma(?: file| design)?|wireframes?|mock-?ups?|brand (?:guidelines?|guide|book|colou?rs?)|style guide|#[0-9a-f]{6}\b)/i.exec(c.text);
    if (asset) {
      const f = firmness(c, asset.index);
      const have = /\b(?:have|attached|here|use|follow|match|provide|share|send)\b/i.test(c.text) && !f.excluded && !c.hedged && !negationAt(c, asset.index);
      hits.push({ ...base, kind: "asset", status: have ? "confirmed" : "unclear", detail: have ? phraseFrom(c, asset.index, asset[0].length, 4).quote : "", ...phraseFrom(c, asset.index, asset[0].length, 4), note: have ? "A design source is named." : "Mentioned, but it isn't clear one exists." });
    } else if (like && url) {
      const from = Math.min(like.index, url.index);
      const end = Math.max(like.index + like[0].length, url.index + url[0].length);
      const firm = !c.hedged && !negationAt(c, from);
      hits.push({ ...base, kind: "url", status: firm ? "confirmed" : "unclear", detail: firm ? url[0] : "", start: c.start + from, quote: c.text.slice(from, end), note: firm ? "A specific site is given as a reference." : HEDGED_NOTE });
    } else if (like && /^(?:similar|inspired|looks?|in the style|along|just|something)/i.test(like[0])) {
      hits.push({ ...base, kind: "like", status: "unclear", detail: "", ...phraseFrom(c, like.index, like[0].length, 4), note: "Names an example but not what to take from it." });
    }
  }
  if (!hits.length) {
    for (const c of clauses) {
      const m = STYLE.exec(c.text);
      if (m) { hits.push({ ...base, kind: "style", status: "unclear", detail: "", start: c.start + m.index, quote: m[0], note: "A style word with no example site to compare against." }); break; }
    }
  }
  return hits;
}

export function detectHosting(clauses: Clause[]): Hit[] {
  const hits: Hit[] = [];
  const base = { field: "hosting" as const };
  for (const c of clauses) {
    const words = [...c.text.matchAll(/\b(domain(?: name)?|web address|hosting|host(?:ed)?(?= on)|server)\b/gi)];
    if (!words.length) continue;
    const domain = words.some((w) => /domain|address/i.test(w[0]));
    const host = words.some((w) => !/domain|address/i.test(w[0]));
    const label = domain && host ? "Hosting and domain" : domain ? "Domain" : "Hosting";
    const owns = /\b(?:(?:i|we) )?(?:already )?(?:have|own|bought|purchased|registered|paid for)\b|\bhosted on \w+/i.exec(c.text);
    const buys = /\b(?:you|please)\b[^.]{0,20}\b(?:arrange|buy|set up|handle|include|provide)\b/i.exec(c.text);
    const first = owns ?? buys;
    const last = words[words.length - 1];
    const from = Math.min(first?.index ?? Infinity, words[0].index);
    const end = Math.max(last.index + last[0].length, first ? first.index + first[0].length : 0);
    const firm = !!first && !c.hedged && !negationAt(c, end);
    const quote = c.text.slice(from, end).trim();
    hits.push({ ...base, kind: label, label, status: firm ? "confirmed" : "unclear", detail: firm ? quote : "", start: c.start + from, quote, note: firm ? (domain && host ? "Ownership is stated." : domain ? "Covers the domain only." : "Covers hosting only.") : "Mentioned, but it isn't clear who owns or arranges it." });
  }
  return hits;
}

export function detectDone(clauses: Clause[]): Hit[] {
  for (const c of clauses) {
    const m = /\b(?:(?:done|finished|complete|accepted) (?:when|once|if)|success (?:means|is|looks like)|successful (?:if|when)|acceptance criteria|definition of done|happy (?:when|once|if))\b/i.exec(c.text);
    if (!m) continue;
    const p = clausePhrase(c, m.index);
    const rest = p.quote.slice(m[0].length);
    const firm = !c.hedged && rest.trim().split(/\s+/).length >= 3 && !STYLE.test(rest) && !/\b(?:happy|good|satisfied|works well|looks)\b/i.test(rest);
    return [{ field: "done", kind: "done", label: "Definition of done", status: firm ? "confirmed" : "unclear", detail: firm ? p.quote : "", ...p, note: firm ? "A finish condition is stated." : "Not something both sides could check." }];
  }
  return [];
}

export function detectDecider(clauses: Clause[]): Hit[] {
  for (const c of clauses) {
    const m = /\b(?:(?:i|we|[\w.]+(?: \w+)?)(?:'ll| will| can| would)? (?:be )?(?:approves?|approving|signs? off|signing off|decides?|make the final (?:call|decision)|(?:have|has|give|gives) (?:the )?(?:final|last) (?:say|approval|word)))|run (?:it|everything|this|that) (?:past|by) \w+|(?:approval|sign-?off|final (?:say|decision|approval)|decision[- ]maker|point of contact)\b/i.exec(c.text);
    if (!m) continue;
    const p = /^(?:approval|sign|final|decision|point)/i.test(m[0]) ? clausePhrase(c) : phraseFrom(c, m.index, m[0].length, 4);
    const group = /\b(?:we|team|everyone|board|committee|management|partners?|both|family|directors)\b/i.test(c.text);
    const person = /\b(?:i|i'll|me|myself|my|our|mr|mrs|ms|dr|is|owner|manager|founder)\b/i.test(c.text) || /\b[A-Z][a-z]+ (?:will|can|has|gives)\b|\b(?:past|by) (?:[A-Z][a-z]+)\b/.test(c.text);
    const ownApproval = /\b(?:i|I|[A-Z][a-z]+|owner|manager|founder)\b/.test(c.text);
    const firm = !c.hedged && !group && person && ownApproval && !negationAt(c, m.index);
    return [{ field: "decider", kind: "decider", label: "Decision-maker", status: firm ? "confirmed" : "unclear", detail: firm ? p.quote : "", ...p, note: firm ? "One person is named as the approver." : group ? "A group, not one named person." : "Doesn't name who gives final approval." }];
  }
  return [];
}

export function detectGoal(clauses: Clause[]): Hit[] {
  for (const c of clauses) {
    const m = /\b(?:(?:goal|aim|purpose|objective|idea|point) (?:is|here is)(?: to)?|so that|so (?=(?:we|customers|people|clients|patients|they|our)\b)|(?:want|need|like|trying|hoping|help us|helps us) ?(?:us )?(?:to )?(?=(?:get more|increase|grow|reduce|stop|attract|bring in|save|cut|double|boost|reach)\b)|(?:get more|increase|grow|reduce|attract|bring in|boost) (?=\w))/i.exec(c.text);
    if (!m) continue;
    const p = clausePhrase(c, m.index);
    if (/^so (?!that)/i.test(p.quote)) { p.quote = p.quote.slice(3); p.start += 3; }
    const neg = negationAt(c, m.index);
    const firm = !c.hedged && !neg && !c.current;
    return [{ field: "goal", kind: "goal", label: "Goal", status: firm ? "confirmed" : "unclear", detail: firm ? p.quote : "", ...p, note: firm ? "The request gives a reason for the project." : c.current ? "Describes a problem today, not the result wanted." : neg ? NEGATED_NOTE : HEDGED_NOTE }];
  }
  return [];
}

/** Words for the people who will use it. AI must quote one before it can name an audience. */
export const PEOPLE = /\b(?:(?:our|my|the|new|existing|local|regular) ){0,2}(?:customers?|clients?|patients?|students?|parents?|tenants?|guests?|diners?|visitors?|members?|volunteers?|donors?|patrons?|buyers?|shoppers?|(?:sales|support|office|front[- ]desk) (?:team|staff)|staff|employees|doctors?|teachers?|farmers?(?! market)|travell?ers?|tourists?|subscribers?|residents?|devotees|homemakers|job ?seekers|shopkeepers?|grahak(?:on)?|(?:(?:college|school|young|working|busy|small|elderly) )*(?:kids|children|women|men|mothers|couples|professionals|adults|housewives)(?=\s*(?:$|[.,;!?)]|(?:who|to|can|could|should|mostly|mainly|will|aged|between|and (?:young|their)|find|see)\b)))\b/i;
/** Naming the audience outright counts, even in a sentence that asks for nothing. */
const FOR_WHOM = /\b(?:audience|aimed at|meant for|made for|targeting|targeted at|it(?:'s| is) for)\b/i;

export function detectAudience(clauses: Clause[]): Hit[] {
  let fallback: Hit | undefined;
  for (const c of clauses) {
    const m = PEOPLE.exec(c.text);
    const base = { field: "audience" as const, kind: "audience", label: "Audience" };
    if (m) {
      const named = FOR_WHOM.test(c.text) && !c.hedged && !negationAt(c, m.index);
      const f: ReturnType<typeof firmness> = named ? { status: "confirmed", note: "" } : firmness(c, m.index);
      const hit: Hit = { ...base, status: f.status === "confirmed" && !f.excluded ? "confirmed" : "unclear", detail: m[0], start: c.start + m.index, quote: m[0], note: f.excluded ? NEGATED_NOTE : f.note };
      if (hit.status === "confirmed") return [{ ...hit, note: "The request says who will use it." }];
      fallback ??= { ...hit, detail: "" };
    } else if (!fallback) {
      const any = /\b(?:everyone|everybody|anyone|all ages|people|users|folks|the public|log(?=\b[^.]*\b(?:kar|ko|sake|saken|sakein|apne|chahiye)\b))\b/i.exec(c.text);
      if (any) fallback = { ...base, status: "unclear", detail: "", start: c.start + any.index, quote: any[0], note: "Too broad to design for. It names no main group." };
    }
  }
  return fallback ? [fallback] : [];
}
