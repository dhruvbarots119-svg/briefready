"use client";

import { useMemo } from "react";
import { analyzeRequest } from "@/lib/engine/analyze";
import { FIELD, QUESTION_ORDER } from "@/lib/engine/fields";
import { fieldStatuses } from "@/lib/engine/outputs";
import { GROUPS, PLAIN, summarize } from "@/lib/engine/summary";
import type { Point } from "@/lib/engine/types";
import type { Project } from "@/lib/schema";
import { Line, savePoint } from "./brief";
import { RequestText } from "./request-text";
import { button, GrowField, Icon, RemoveButton } from "./ui";

interface Shared {
  doc: Project;
  patch: (p: Partial<Project>) => void;
  active: string | null;
  onActive: (id: string | null) => void;
}

const first = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

/** What the client wrote, marked up, and what it means in plain words. */
export function Said({ doc, patch, active, onActive, onPoint }: Shared & { onPoint: (id: string) => void }) {
  // What they first wrote, not what was settled later: later answers live in the cards and the brief.
  const first = useMemo(() => analyzeRequest(doc.request).points, [doc.request]);
  const s = summarize(doc.engine === "rules" ? first : doc.points.filter((p) => p.source === "rules" || p.source === "ai"));
  return (
    <section aria-labelledby="said-title" className="sheet-top paper p-5 text-left sm:p-7">
      <p className="text-[0.9375rem] text-soft">Step 1</p>
      <h2 id="said-title" className="text-[1.75rem] leading-tight font-medium tracking-[-0.03em]">What your client is asking for</h2>

      <div className="mt-4 rounded-2xl bg-mist px-4 py-3">
        <p className="text-[0.9375rem] text-soft">They wrote</p>
        <RequestText text={doc.request} points={doc.points.filter((p) => p.source !== "reply")} vague={doc.vague} active={active} onSelect={onPoint} />
      </div>

      <h3 className="mt-5 font-medium">In plain words</h3>
      {s.empty ? (
        <p className="mt-1">I couldn’t find any project details in this message. If it isn’t in English, or it’s just a greeting, ask them what they need built, by when, and for how much.</p>
      ) : (
        <ul className="mt-1 space-y-2">
          <li className="flex gap-3"><Bullet tone="ink" /><span className="text-lg font-medium tracking-[-0.01em]">{s.wants}</span></li>
          {s.clear.length > 0 && <li className="flex gap-3"><Bullet tone="ink" /><span><b className="font-medium">They told you</b> {s.clear.join("; ")}.</span></li>}
          {s.unclear.length > 0 && <li className="flex gap-3"><Bullet tone="mark" /><span><b className="font-medium">They hinted at</b> {s.unclear.map((u) => `${PLAIN[u.field]}${u.quote ? ` (“${u.quote}”)` : ""}`).join(", ")}, <b className="font-medium">but didn’t pin it down.</b></span></li>}
          {s.missing.length > 0 && <li className="flex gap-3"><Bullet tone="none" /><span><b className="font-medium">They didn’t mention</b> {s.missing.map((f) => PLAIN[f]).join(", ")}.</span></li>}
        </ul>
      )}

      {doc.vague.length > 0 && (
        <details className="group mt-5 border-t border-hair pt-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-medium [&::-webkit-details-marker]:hidden">
            <span>{doc.vague.length === 1 ? "1 word that means different things to different people" : `${doc.vague.length} words that mean different things to different people`}</span>
            <Icon name="chevron" className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="pb-1">
            {doc.vague.map((v) => (
              <li key={v.id} id={v.id} className="flex items-start gap-1 py-1" onMouseEnter={() => onActive(v.id)} onMouseLeave={() => onActive(null)}>
                <div className="min-w-0 flex-1">
                  <span className="hl hl-vague font-medium">{v.quote}</span>
                  <GrowField className="-ml-3 text-[0.9375rem] leading-snug" label={`Why “${v.quote}” is vague`} value={v.why} onChange={(why) => patch({ vague: doc.vague.map((x) => (x.id === v.id ? { ...x, why } : x)) })} />
                </div>
                <RemoveButton label={`Remove vague word ${v.quote}`} onClick={() => patch({ vague: doc.vague.filter((x) => x.id !== v.id) })} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Bullet({ tone }: { tone: "ink" | "mark" | "none" }) {
  const look = { ink: "bg-ink", mark: "bg-mark", none: "border-[1.5px] border-dashed border-edge" }[tone];
  return <span aria-hidden="true" className={`mt-2 size-2.5 shrink-0 rounded-full ${look}`} />;
}

/** How close the project is to something you can put a price on. */
export function Readiness({ doc }: { doc: Project }) {
  const details = fieldStatuses(doc.points), settled = details.filter((d) => d.status === "confirmed").length, total = details.length;
  const left = total - settled;
  const [title, text] =
    !left ? ["Ready to quote", "Every key detail is agreed. Send the brief and get a yes."]
    : left <= 2 ? ["Almost ready to quote", `${left === 1 ? "One thing is" : "Two things are"} still open.`]
    : settled >= total / 2 ? ["Getting there", `${left} things are still open. The reply on this page asks about them.`]
    : ["Not ready to quote yet", `${left} of ${total} things you need for a price are unclear or missing.`];
  return (
    <div className="flex items-center gap-5">
      <div role="img" aria-label={`${settled} of ${total} details confirmed`} className="grid size-22 shrink-0 place-items-center rounded-full transition-[background] duration-700"
        style={{ background: `conic-gradient(var(--color-ink) ${(settled / total) * 360}deg, var(--color-hair) 0)` }}>
        <span className="grid size-17 place-items-center rounded-full bg-paper text-xl font-medium tabular-nums">{settled}/{total}</span>
      </div>
      <div className="min-w-0">
        <h2 className="text-[1.75rem] leading-tight font-medium tracking-[-0.03em]">{title}</h2>
        <p className="text-soft">{text}</p>
      </div>
    </div>
  );
}

/** The seven things every project needs, each with what the client said about it. */
export function Checklist({ doc, patch, open, onOpen, onActive, onQuote }: Shared & { open: string | null; onOpen: (id: string | null) => void; onQuote: (id: string) => void }) {
  const rank = (p: Point) => (p.status === "confirmed" ? 1 : 0) * 100 + QUESTION_ORDER.indexOf(p.field);
  function add() {
    const id = `p-${crypto.randomUUID()}`;
    patch({ points: [...doc.points, { id, field: "features", label: "New feature", status: "unclear", detail: "", note: "Added by you.", source: "user" }] });
    onOpen(id);
  }
  return (
    <section aria-labelledby="check-title" className="text-left">
      <p className="text-[0.9375rem] text-soft">Step 2</p>
      <h2 id="check-title" className="sr-only">What you need before you give a price</h2>
      <Readiness doc={doc} />
      <p className="mt-3 text-soft">Select any line to type in an answer you already know.</p>
      <div className="mt-4 grid gap-3">
        {GROUPS.map((g) => {
          const points = doc.points.filter((p) => g.fields.includes(p.field)).sort((a, b) => rank(a) - rank(b));
          const left = points.filter((p) => p.status !== "confirmed").length;
          return (
            <article key={g.id} aria-labelledby={`g-${g.id}`} className={`rounded-[1.25rem] border p-4 transition-colors sm:px-5 ${left ? "border-[#d6d6d6] bg-paper shadow-[0_14px_30px_-26px_rgb(0_0_0/0.5)]" : "border-hair bg-mist/70"}`}>
              <header className="flex items-start justify-between gap-3">
                <h3 id={`g-${g.id}`} className="text-[1.125rem] leading-snug font-medium tracking-[-0.01em]">{g.title}</h3>
                {left
                  ? <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-mark px-2.5 text-sm font-medium">{left} to ask</span>
                  : <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-ink px-2.5 text-sm font-medium text-paper"><Icon name="check" className="size-3.5" /> Clear</span>}
              </header>
              {left > 0 && <p className="mt-1 text-[0.9375rem] text-soft">{first(FIELD[g.fields[0]].why)}</p>}
              <ul className="mt-2 border-t border-hair">
                {points.map((p) => (
                  <Line key={p.id} point={p} why={doc.whys[p.field] ?? FIELD[p.field].why} expanded={open === p.id} onOpen={onOpen} onHover={onActive} onQuote={onQuote}
                    onSave={(change, why) => { savePoint(doc, patch, p.id, change, why); onOpen(null); }} onRemove={() => { patch({ points: doc.points.filter((x) => x.id !== p.id) }); onOpen(null); }} />
                ))}
              </ul>
              {g.id === "scope" && <button type="button" className={`${button.text} no-print mt-1`} onClick={add}><Icon name="plus" /> Add a feature</button>}
            </article>
          );
        })}
      </div>
    </section>
  );
}
