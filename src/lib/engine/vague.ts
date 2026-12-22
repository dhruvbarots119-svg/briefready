import { hindiVague } from "./hindi";
import { normalise } from "./text";
import type { VagueFlag } from "./types";

/** Words that sound like requirements but cannot be built, priced or tested. */
const TERMS: [RegExp, string][] = [
  [/\bmodern\b/gi, "Everyone pictures something different. It names no colours, layout or example site to follow."],
  [/\b(?:simple|basic)\b/gi, "Could mean few pages, few features or a plain look. Each one changes the price."],
  [/\b(?:clean(?=\s*(?:$|[.,!?;)]|and\b|but\b|design|look|layout|ui\b|interface|website|site|modern|simple|style|app|page|feel))|minimal(?:ist|istic)?)\b/gi, "A matter of taste. Without a reference site there is no way to check it was achieved."],
  [/\b(?:asap|as soon as possible|urgent(?:ly)?|right away|immediately|jaldi|jldi)\b/gi, "Shows urgency but gives no date, so nothing can be scheduled against it."],
  [/\b(?:quick(?:ly)?|soon|fast(?!\s+food)|speedy|rapidly)\b/gi, "No date, duration or speed target. It could mean days, weeks or page load time."],
  [/\b(?:cheap(?:ly)?|affordable|inexpensive|low[- ]cost|budget[- ]friendly|reasonabl[ey](?:\s+price[ds]?)?|low budget|tight budget|small budget|limited budget|budget (?:is |'s )?(?:low|tight|small|limited|kam)|kam budget|sasta|saste|sasti)\b/gi, "Relative to an amount nobody has stated. It needs a figure or a ceiling."],
  [/\b(?:user[- ]friendly|easy[- ]to[- ]use|easy to (?:manage|update|navigate|understand)|intuitive)\b/gi, "Depends on who the user is and what they need to do. Name the task that must be easy."],
  [/\b(?:professional(?:[- ]looking)?|premium|high[- ]quality|top[- ]notch|world[- ]class|classy|elegant)\b/gi, "A judgement, not a requirement. It needs an example the client considers good enough."],
  [/\b(?:beautiful|attractive|nice(?:r|[- ]looking)?(?!\s+to\s+have)|good[- ]looking|fresh look|stunning|eye[- ]catching|sleek|stylish|cool|trendy|pretty|appealing|sexx*y+|sexi|awesome|amazing|fancy|catchy|perfect|wow|mast|badhiya|zabardast)\b/gi, "Personal taste. Two people can look at the same page and disagree."],
  [/\b(?:unique|innovative|creative|different from others|stand(?:s)? out)\b/gi, "Says what to avoid being, not what to build. Ask which competitors it should differ from."],
  [/\b(?:state[- ]of[- ]the[- ]art|cutting[- ]edge|latest (?:tech(?:nology|nologies)?|design|trends?)|advanced|smart)\b/gi, "Names no specific technology or capability, so it cannot be estimated."],
  [/\b(?:scalable|robust|seamless(?:ly)?|flexible|powerful|efficient)\b/gi, "Needs a number to mean anything, such as how many users or orders it must handle."],
  [/\b(?:secure|safe)\b/gi, "Security has levels. It needs to say what data is protected and from whom."],
  [/\b(?:engaging|interactive|dynamic|fun)\b/gi, "Could mean animation, forms or fresh content. Each is a different piece of work."],
  [/\b(?:a few|some|several|a couple of|various|many|lots of)(?=\s+(?:\w+\s+)?(?:pages?|features?|sections?|photos?|images?|products?|changes?|things?|reports?|forms?|integrations?|weeks?|days?|months?)\b)/gi, "No count given, so the amount of work is open-ended."],
  [/\b(?:etc|and so on|and more|and stuff|or something|the usual|usual (?:stuff|features|pages)|and everything|whatever (?:works|is needed)|all the (?:features|basics))\b/gi, "Leaves the list open. Anything could be added later as \"already agreed\"."],
  [/\b(?:improve|better|optimi[sz]ed?|enhanced?)\b/gi, "Better than what, and by how much? It needs a current problem or a measure."],
];

export function findVagueTerms(request: string): VagueFlag[] {
  const text = normalise(request);
  const flags: VagueFlag[] = [];
  for (const [pattern, why] of TERMS) {
    for (const m of text.matchAll(pattern)) {
      const end = m.index + m[0].length;
      if (flags.some((f) => m.index < f.start + f.quote.length && end > f.start)) continue;
      flags.push({ id: `v${m.index}`, quote: request.slice(m.index, end), start: m.index, why });
    }
  }
  flags.push(...hindiVague(request));
  return flags.sort((a, b) => a.start - b.start);
}
