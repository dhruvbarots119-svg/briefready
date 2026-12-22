import type { Hit } from "./detectors";
import type { FieldId, VagueFlag } from "./types";

/**
 * The basics in Hindi script: what to build, by when, for how much, for whom, and the most common features.
 * It follows the same rule as English: anything tentative, rounded or half-said stays Unclear.
 */
const word = (source: string, flags = "u") => new RegExp(`(?<![\\p{L}\\p{M}])(?:${source})(?![\\p{L}\\p{M}])`, flags);
// Some keyboards leave the dot (nukta) off letters such as ज़ and फ़, so it is always optional.
const Z = "ज़?", F = "फ़?";

const WANT = /चाहिए|चाहिये|चाहते|चाहता|चाहती|बनवा|बनाना|बनानी|बनाओ|बना द|ज़?रूरत|जरूरत|सक(?:ें|े|ते|ता|ती)/u;
const HEDGE = /शायद|हो सके तो|पता नहीं|तय नहीं|सोच रह|बाद में/u;
const NOT = /नहीं|नही|मत(?![\p{L}\p{M}])|बिना/u;
const ROUGH = /लगभग|करीब|क़रीब|आसपास|आस-पास/u;

const NUM = "[\\d०-९][\\d०-९,]*(?:\\.\\d+)?";
const AMOUNT = word(`₹\\s*${NUM}(?:\\s*(?:ह${Z}ार|लाख|करोड़))?|${NUM}\\s*(?:(?:ह${Z}ार|लाख|करोड़)(?:\\s*(?:रुपये|रुपए|रुपय|रूपये|रु))?|रुपये|रुपए|रुपय|रूपये|रु)`);
const MONTHS = `जनवरी|${F}रवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|अक्तूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर`;
const DATE = word(`[\\d०-९]{1,2} (?:${MONTHS})(?: [\\d०-९]{4})?`);
const SOFT = word(`(?:दिवाली|दीवाली|होली|ईद|नवरात्रि|क्रिसमस|नए साल|${MONTHS})(?: (?:से पहले|तक))?|अगले (?:ह${F}्ते|हफ्ते|महीने|साल)|(?:${NUM}|एक|दो|तीन|चार) (?:दिन|दिनों|ह${F}्ते|हफ्ते|ह${F}्तों|हफ्तों|महीने|महीनों)(?: (?:में|के अंदर))?`);
const URGENT = word("जल्दी|जल्द|तुरंत|फौरन");
export const HINDI_PEOPLE = word(`ग्राहक(?:ों)?|कस्टमर(?:्स)?|मरी${Z}(?:ों)?|छात्र(?:ों)?|विद्यार्थी|विद्यार्थियों|माता-पिता|अभिभावक(?:ों)?|किसान(?:ों)?|सदस्य(?:ों)?|मेहमान(?:ों)?|यात्री|यात्रियों|कर्मचारी|कर्मचारियों`);
const ANYONE = word("लोग|लोगों|सब|सभी");

const PROJECTS: [string, RegExp][] = [
  ["Mobile app", word("मोबाइल (?:ऐप|एप|ऐप्प|एप्लिकेशन)")],
  ["Online store", word("ऑनलाइन (?:स्टोर|दुकान|शॉप)")],
  ["Website", word("वेबसाइट|वेबसाईट|वेब साइट|साइट")],
];
const APP = word("(?:एक )?(?:ऐप|एप|ऐप्प|एप्लिकेशन|सॉफ्टवेयर|सॉफ़्टवेयर)");
const FEATURES: [string, RegExp][] = [
  ["Online ordering", word("(?:ऑनलाइन )?(?:ऑर्डर|आर्डर)")],
  ["Online booking", word("(?:ऑनलाइन )?(?:बुकिंग|अपॉइंटमेंट|अपॉइन्टमेंट)")],
  ["User login", word("लॉगिन|लॉग इन")],
  ["Photo gallery", word("गैलरी")],
  ["Customer reviews", word("रिव्यू")],
  ["Home delivery", word("(?:होम )?डिलीवरी")],
];
const METHOD = word("यूपीआई|रेज़रपे|रेजरपे|फोनपे|पेटीएम|गूगल पे");
const PAY = word(`(?:ऑनलाइन )?(?:पेमेंट|भुगतान)|(?:पैसे|${F}ीस) ऑनलाइन|ऑनलाइन (?:पैसे|${F}ीस)`);
const SYSTEM = word("व्हाट्सएप|व्हाट्सऐप|वॉट्सऐप|वाट्सएप|इंस्टाग्राम|फेसबुक", "gu");

const STATED = "Stated directly in the request.", TENTATIVE = "The wording is tentative, so it isn't a firm requirement yet.";
const PASSING = "Mentioned in passing. The request doesn't clearly ask for it.", RULED_OUT = "The request rules this out.";

export function detectHindi(text: string): Hit[] {
  const hits: Hit[] = [];
  if (!/[\u0900-\u097f]/.test(text)) return hits;
  for (const s of text.matchAll(/[^।.!?\n]+/g)) {
    const t = s[0], hedged = HEDGE.test(t), wanted = WANT.test(t);
    const add = (field: FieldId, label: string, kind: string, m: RegExpExecArray, status: "confirmed" | "unclear", detail: string, note: string) =>
      hits.push({ field, label, kind, status, detail: status === "confirmed" ? detail : "", start: s.index + m.index, quote: m[0], note });
    const firm = wanted && !hedged;
    const why = hedged ? TENTATIVE : wanted ? STATED : PASSING;
    /** Hindi puts "नहीं" after the thing it rules out, so look at the rest of that clause. */
    const ruledOut = (m: RegExpExecArray) => NOT.test(t.slice(m.index + m[0].length).split(/[,;]|लेकिन|पर /u)[0]);

    const project = PROJECTS.map(([name, re]) => [name, re.exec(t)] as const).find(([, m]) => m);
    if (project) add("project", "Project type", project[0], project[1]!, firm && !ruledOut(project[1]!) ? "confirmed" : "unclear", project[0], why);
    else {
      const app = APP.exec(t);
      if (app && wanted) add("project", "Project type", "generic", app, "unclear", "", "Doesn't say whether this runs on the web, on phones or both.");
    }
    const people = HINDI_PEOPLE.exec(t), anyone = ANYONE.exec(t);
    if (people) add("audience", "Audience", "audience", people, firm && !ruledOut(people) ? "confirmed" : "unclear", people[0], firm ? "The request says who will use it." : why);
    else if (anyone && wanted) add("audience", "Audience", "audience", anyone, "unclear", "", "Too broad to design for. It names no main group.");

    for (const [name, re] of FEATURES) {
      const m = re.exec(t);
      if (!m) continue;
      if (!hedged && ruledOut(m)) add("exclusions", "Out of scope", name, m, "confirmed", name, RULED_OUT);
      else add("features", name, name, m, firm ? "confirmed" : "unclear", name, why);
    }
    const method = METHOD.exec(t), pay = PAY.exec(t);
    if (pay && !hedged && ruledOut(pay)) add("payments", "Payments", "none", pay, "confirmed", "No online payments", RULED_OUT);
    else if (method) add("payments", "Payments", "method", method, firm && !ruledOut(method) ? "confirmed" : "unclear", method[0], firm ? "A payment method is named." : why);
    else if (pay) add("payments", "Payments", "generic", pay, "unclear", "", "Payments are wanted, but no method or provider is named.");
    for (const m of t.matchAll(SYSTEM)) add("integrations", "Third-party systems", m[0], m, "unclear", "", "Named, but the request doesn't say how it should connect.");

    const amount = AMOUNT.exec(t);
    if (amount) {
      const cue = /बजट|खर्च|दे सक/u.test(t), rough = ROUGH.test(t);
      add("budget", "Budget", amount[0].replace(/\s/g, ""), amount, cue && !rough && !hedged ? "confirmed" : "unclear", amount[0],
        !cue ? "An amount is given, but the request doesn't say it is the project budget." : rough || hedged ? "An approximate figure, not an agreed limit." : "An amount is stated for the project.");
    } else {
      const m = word("(?:कम |सीमित )?बजट(?: कम)?|सस्त(?:ी|ा|े)").exec(t);
      if (m) add("budget", "Budget", "word", m, "unclear", "", "Mentions the cost but gives no figure.");
    }

    const date = DATE.exec(t), soft = SOFT.exec(t), urgent = URGENT.exec(t);
    if (date) {
      const due = /^\s*(?:तक|से पहले|को)/u.test(t.slice(date.index + date[0].length)), sure = due && !hedged && !ROUGH.test(t);
      add("deadline", "Deadline", date[0], date, sure ? "confirmed" : "unclear", date[0], sure ? "An exact date is given." : "A date is given, but the request doesn't say it is the launch date.");
    } else if (soft && (wanted || /तक|से पहले/u.test(t))) add("deadline", "Deadline", "soft", soft, "unclear", "", "A rough time, not an exact calendar date.");
    else if (urgent) add("deadline", "Deadline", "urgent", urgent, "unclear", "", "Signals urgency but gives no date.");
  }
  return hits;
}

const VAGUE: [RegExp, string][] = [
  [word("अच्छ(?:ी|ा|े)|सुंदर|सुन्दर|बढ़िया|शानदार|मस्त|खूबसूरत", "gu"), "Personal taste. Two people can look at the same page and disagree."],
  [word("सस्त(?:ी|ा|े)|कम बजट", "gu"), "Relative to an amount nobody has stated. It needs a figure or a ceiling."],
  [word("जल्दी|जल्द|तुरंत|फौरन", "gu"), "Shows urgency but gives no date, so nothing can be scheduled against it."],
  [word("मॉडर्न|आधुनिक", "gu"), "Everyone pictures something different. It names no colours, layout or example site to follow."],
  [word("सरल|आसान|सिंपल|साधारण", "gu"), "Could mean few pages, few features or a plain look. Each one changes the price."],
  [word("प्रोफेशनल|प्रीमियम", "gu"), "A judgement, not a requirement. It needs an example the client considers good enough."],
];
export const hindiVague = (text: string): VagueFlag[] =>
  VAGUE.flatMap(([re, why]) => [...text.matchAll(re)].map((m) => ({ id: `v${m.index}`, quote: m[0], start: m.index, why })));
