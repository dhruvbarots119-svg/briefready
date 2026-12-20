import { Fragment } from "react";
import type { Point, VagueFlag } from "@/lib/engine/types";
import { STATUS_LABEL } from "./ui";

interface Span { id: string; start: number; end: number; kind: "confirmed" | "unclear" | "vague"; title: string }

/** The original request with cited phrases marked. Selecting a mark opens its point. */
export function RequestText({ text, points, vague, active, onSelect }: { text: string; points: Point[]; vague: VagueFlag[]; active: string | null; onSelect: (id: string) => void }) {
  const spans: Span[] = [];
  for (const p of points) {
    if (!p.quote || p.start === undefined || p.status === "missing") continue;
    spans.push({ id: p.id, start: p.start, end: p.start + p.quote.length, kind: p.status, title: `${STATUS_LABEL[p.status as keyof typeof STATUS_LABEL]}: ${p.label}` });
  }
  for (const v of vague) spans.push({ id: v.id, start: v.start, end: v.start + v.quote.length, kind: "vague", title: "Vague term" });

  // Phrases can overlap, so cut the text at every edge and style each slice once.
  const cuts = [...new Set([0, text.length, ...spans.flatMap((s) => [s.start, s.end])])].sort((a, b) => a - b);
  const anchored = new Set<string>();

  return (
    <p className="text-lg leading-9 whitespace-pre-wrap [overflow-wrap:anywhere]">
      {cuts.slice(0, -1).map((from, i) => {
        const slice = text.slice(from, cuts[i + 1]);
        const here = spans.filter((s) => s.start <= from && s.end >= cuts[i + 1]);
        if (!here.length) return <Fragment key={from}>{slice}</Fragment>;
        const term = here.find((s) => s.kind === "vague");
        const cited = here.filter((s) => s.kind !== "vague").sort((a, b) => a.end - a.start - (b.end - b.start))[0];
        const anchors = here.filter((s) => !anchored.has(s.id));
        anchors.forEach((s) => anchored.add(s.id));
        const style = [
          "hl",
          cited && `hl-${cited.kind}`,
          term && !cited && "hl-vague",
          here.some((s) => s.id === active) && "hl-active",
        ].filter(Boolean).join(" ");
        return (
          <Fragment key={from}>
            {anchors.map((s) => <span key={s.id} id={`mark-${s.id}`} className="scroll-mt-40" />)}
            <a href={`#${(cited ?? term)!.id}`} onClick={(e) => { e.preventDefault(); onSelect((cited ?? term)!.id); }} className={style} title={here.map((s) => s.title).join(", ")}>
              {slice}
              <span className="sr-only"> ({here.map((s) => s.title).join(", ")})</span>
            </a>
          </Fragment>
        );
      })}
    </p>
  );
}
