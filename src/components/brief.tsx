"use client";

import { useState } from "react";
import { FIELD, FIELDS, QUESTION_ORDER } from "@/lib/engine/fields";
import { allToMarkdown, briefToMarkdown, buildBrief, buildDecisions, buildDeliverables, buildQuestions, fieldStatuses, TBC } from "@/lib/engine/outputs";
import type { Point, Status } from "@/lib/engine/types";
import type { Project } from "@/lib/schema";
import { react } from "./signals";
import { button, CopyButton, GrowField, Icon, RemoveButton, STATUS_LABEL, StatusDot } from "./ui";

/** WhatsApp marks bold text with single stars. */
const chatText = (markdown: string) => markdown.replace(/^## (.*)$/gm, "*$1*").replace(/\*\*(.+?)\*\*/g, "*$1*");
export const whatsapp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** Everything that can be copied or sent, worked out from the project as it is now. */
export function outputs(doc: Project) {
  const rows = buildBrief(doc.points);
  const deliverables: NonNullable<Project["deliverables"]> = doc.deliverables ?? buildDeliverables(doc.points);
  const questions = doc.questions ?? openQuestions(doc);
  const decisions = buildDecisions(doc.points).map((d) => ({ ...d, why: doc.whys[d.field] ?? d.why }));
  const brief = () => briefToMarkdown(rows, deliverables);
  return { rows, deliverables, questions, brief, chatBrief: () => chatText(brief()), all: () => allToMarkdown(doc, { decisions, questions, rows, deliverables }) };
}
/** A follow-up only asks what is still open. The first message is topped up to five questions. */
export function openQuestions(doc: Project) {
  const all = buildQuestions(doc.points, doc.vague);
  return doc.rounds.length ? all.filter((q) => q.field !== "extra") : all;
}

interface Props {
  doc: Project;
  patch: (p: Partial<Project>) => void;
  open: string | null;
  onOpen: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onQuote: (id: string) => void;
}

/** The agreed document. It fills itself in, and every line can be changed by selecting it. */
export function Brief({ doc, patch, open, onOpen, onHover, onQuote }: Props) {
  const { deliverables, brief, chatBrief, all } = outputs(doc);
  const details = fieldStatuses(doc.points), settled = details.filter((d) => d.status === "confirmed").length;
  const clear = (p: Point) => p.status === "confirmed";
  const agreed = FIELDS.map((f) => ({ field: f, points: doc.points.filter((p) => p.field === f.id && clear(p)) })).filter((g) => g.points.length);
  const rank = (p: Point) => QUESTION_ORDER.indexOf(p.field);
  const undecided = doc.points.filter((p) => !clear(p)).sort((a, b) => rank(a) - rank(b));

  function save(id: string, change: Partial<Point>, why?: string) {
    const old = doc.points.find((p) => p.id === id)!;
    const points = doc.points.map((p) => (p.id === id ? { ...p, ...change } : p));
    patch({ points, ...(why === undefined ? {} : { whys: { ...doc.whys, [old.field]: why } }) });
    onOpen(null);
    if (change.status === "confirmed" && old.status !== "confirmed") {
      const finished = fieldStatuses(points).every((d) => d.status === "confirmed");
      react(finished ? { face: "done", ms: 2600, say: "All done!", sound: "done" } : { face: "happy", ms: 1400, say: "Got it!", sound: "gotit" });
    }
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`line-${id}`)?.focus({ preventScroll: true })));
  }
  const line = (p: Point) => (
    <Line key={p.id} point={p} why={doc.whys[p.field] ?? FIELD[p.field].why} expanded={open === p.id} onOpen={onOpen} onHover={onHover} onQuote={onQuote}
      onSave={(change, why) => save(p.id, change, why)} onRemove={() => { patch({ points: doc.points.filter((x) => x.id !== p.id) }); onOpen(null); }} />
  );
  function add() {
    const id = `p-${crypto.randomUUID()}`;
    patch({ points: [...doc.points, { id, field: "features", label: "New feature", status: "unclear", detail: "", note: "Added by you.", source: "user" }] });
    onOpen(id);
  }

  return (
    <>
    <article id="brief" aria-labelledby="brief-title" className="sheet-top paper text-left">
      <header className="px-5 pt-5 sm:px-8 sm:pt-7">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="brief-title" className="text-[1.75rem] leading-tight font-medium tracking-[-0.03em]">Brief</h2>
          <p className="text-soft tabular-nums"><b className="font-medium text-ink">{settled}</b> of {details.length} confirmed</p>
        </div>
        <div aria-hidden="true" className="no-print mt-3 h-2 overflow-hidden rounded-full bg-hair">
          <div className="h-full rounded-full bg-mark transition-[width] duration-700 ease-settle" style={{ width: `${(settled / details.length) * 100}%` }} />
        </div>
      </header>

      <section aria-labelledby="agreed-title" className="mt-7 px-5 sm:px-8">
        <h3 id="agreed-title" className="font-medium">Confirmed</h3>
        {agreed.length ? <ul className="mt-2 border-t border-hair">{agreed.flatMap((g) => g.points.map(line))}</ul>
          : <p className="mt-2 text-soft">Nothing yet. Details appear here as your client confirms them.</p>}
        <button type="button" className={`${button.text} no-print mt-1`} onClick={add}><Icon name="plus" /> Add a feature</button>
      </section>

      {undecided.length > 0 && (
        <section aria-labelledby="open-title" className="mt-7 px-5 sm:px-8">
          <h3 id="open-title" className="font-medium">Still to decide <span className="ml-1 rounded-full bg-mark px-2 py-0.5 text-sm tabular-nums">{undecided.length}</span></h3>
          <p className="no-print mt-1 text-[0.9375rem] text-soft">These fill in from your client’s reply. Know one already? Select it.</p>
          <ul className="mt-2 border-t border-hair">{undecided.map(line)}</ul>
        </section>
      )}

      <section aria-labelledby="deliver-title" className="mt-7 px-5 pb-7 sm:px-8">
        <h3 id="deliver-title" className="font-medium">What you’ll deliver</h3>
        <ul className="mt-2 border-t border-hair">
          {deliverables.map((d, i) => {
            const change = (p: Partial<(typeof deliverables)[number]>) => patch({ deliverables: deliverables.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <li key={d.id} className="flex items-start gap-1 border-b border-hair py-1">
                <label className="-ml-2.5 flex size-11 shrink-0 items-center justify-center"><input type="checkbox" className="size-5 accent-ink" checked={!!d.done} onChange={(e) => change({ done: e.target.checked })} aria-label={`Done: ${d.text || "new item"}`} /></label>
                <GrowField className={`flex-1 pt-0.5 ${d.done ? "line-through" : ""} ${d.done || d.text.includes(TBC) ? "text-soft" : ""}`} label={`Deliverable ${i + 1}`} value={d.text} placeholder="Describe the deliverable" onChange={(text) => change({ text })} />
                <RemoveButton label={`Remove deliverable ${d.text || i + 1}`} onClick={() => patch({ deliverables: deliverables.filter((_, j) => j !== i) })} />
              </li>
            );
          })}
        </ul>
        <ListActions add="Add a deliverable" onAdd={() => patch({ deliverables: [...deliverables, { id: crypto.randomUUID(), text: "", resolved: true }] })}
          onUndo={doc.deliverables && (() => patch({ deliverables: undefined }))} />
      </section>

      <footer className="no-print sticky bottom-0 z-10 rounded-b-[1.125rem] border-t border-hair bg-paper px-5 py-3 sm:px-8">
        <div className="flex gap-2 max-sm:[&>*]:flex-1">
          <CopyButton tone="mark" label="Copy brief" text={brief} />
          <a href={whatsapp(chatBrief())} target="_blank" rel="noopener noreferrer" className={button.soft} aria-label="Send the brief on WhatsApp"><Icon name="send" /> WhatsApp</a>
        </div>
      </footer>
    </article>
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      <button type="button" className={button.soft} onClick={() => window.print()}><Icon name="print" /> Save as PDF</button>
      <CopyButton tone="soft" label="Copy all as Markdown" text={all} />
    </div>
    </>
  );
}

function StatusTag({ status }: { status: Status }) {
  if (status === "confirmed") return <><StatusDot status="confirmed" className="size-5.5" /><span className="sr-only">Confirmed</span></>;
  const tone = { unclear: "bg-mark", missing: "border border-dashed border-edge text-soft" }[status];
  return <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-sm font-medium ${tone}`}>{STATUS_LABEL[status]}</span>;
}

/** One line of the brief. Selecting it opens the answer for editing in place. */
function Line({ point: p, why, expanded, onOpen, onHover, onQuote, onSave, onRemove }: {
  point: Point; why: string; expanded: boolean; onOpen: (id: string | null) => void; onHover: (id: string | null) => void; onQuote: (id: string) => void;
  onSave: (change: Partial<Point>, why?: string) => void; onRemove: () => void;
}) {
  const group = FIELD[p.field].label, done = p.status === "confirmed";
  const name = done ? group : p.label;
  // Repeating the answer word for word as a quote would add nothing.
  const cite = p.quote && (!done || p.quote.toLowerCase() !== p.detail.toLowerCase());
  return (
    <li id={p.id} className="scroll-mt-24 border-b border-hair" onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)}>
      <button id={`line-${p.id}`} type="button" aria-expanded={expanded} onClick={() => onOpen(expanded ? null : p.id)}
        className="-mx-3 grid w-[calc(100%+1.5rem)] grid-cols-[1fr_auto] items-center gap-x-4 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-mist sm:grid-cols-[8.5rem_1fr_auto]">
        <span className={done ? "text-soft" : "font-medium"}>{name}</span>
        <span className={`[overflow-wrap:anywhere] max-sm:col-span-2 max-sm:row-start-2 ${done ? "font-medium" : "text-soft"}`}>{done ? (p.detail || p.label).replace(/^\p{Ll}/u, (c) => c.toUpperCase()) : TBC}</span>
        <StatusTag status={p.status} />
      </button>
      {!expanded && (cite || !done) && (
        <p className="pb-3 text-[0.9375rem] leading-snug text-soft sm:pl-[9.5rem]">
          {cite && <>They said <a href={`#mark-${p.id}`} onClick={(e) => { e.preventDefault(); onQuote(p.id); }} className={`hl hl-${done ? "confirmed" : "unclear"} text-ink`}>“{p.quote}”</a>{!done && ". "}</>}
          {!done && (p.status === "unclear" ? p.note : why)}
        </p>
      )}
      {expanded && <Editor point={p} reason={p.status === "missing" ? why : p.note} onCancel={() => onOpen(null)} onRemove={onRemove} onSave={onSave} />}
    </li>
  );
}

function Editor({ point: p, reason, onSave, onCancel, onRemove }: {
  point: Point; reason: string; onSave: (change: Partial<Point>, why?: string) => void; onCancel: () => void; onRemove: () => void;
}) {
  const [detail, setDetail] = useState(p.detail);
  const [status, setStatus] = useState<Status>(p.status);
  const [text, setText] = useState(reason);
  const custom = p.source === "user" && p.label === "New feature";
  const needsAnswer = status === "confirmed" && !detail.trim();

  function save() {
    if (needsAnswer) return;
    const answer = detail.trim(), change: Partial<Point> = { status, detail: answer };
    if (custom && answer) change.label = answer;
    if (status !== p.status || answer !== p.detail) { change.source = "user"; change.note = status === "confirmed" ? "Confirmed by you." : "Status set by you."; }
    if (text !== reason && status !== "missing") change.note = text;
    onSave(change, text !== reason && status === "missing" ? text : undefined);
  }
  return (
    <form className="reveal mb-4 rounded-2xl bg-mist p-4" onSubmit={(e) => { e.preventDefault(); save(); }} onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}>
      <label htmlFor={`answer-${p.id}`} className="font-medium">{custom ? "Feature" : "Answer"}</label>
      <div className="grow-field boxed mt-1.5" data-value={detail || "What did they decide?"}>
        {/* Typing an answer is how most people confirm a point, so select it for them. */}
        <textarea id={`answer-${p.id}`} autoFocus rows={1} value={detail} placeholder="What did they decide?" enterKeyHint="done"
          aria-describedby={needsAnswer ? `hint-${p.id}` : undefined}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); save(); } }}
          onChange={(e) => { setDetail(e.target.value); if (!detail.trim() && e.target.value.trim()) setStatus("confirmed"); }} />
      </div>
      <fieldset className="mt-3">
        <legend className="sr-only">Status</legend>
        <div className="flex flex-wrap gap-2">
          {(["confirmed", "unclear", "missing"] as const).map((s) => (
            <label key={s} className="press inline-flex min-h-10 items-center gap-2 rounded-full border border-edge bg-paper pr-4 pl-2 has-checked:border-ink has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
              <input type="radio" name={`status-${p.id}`} value={s} checked={status === s} onChange={() => setStatus(s)} className="sr-only" />
              <StatusDot status={s} className={`size-6 ${s === "confirmed" && status === s ? "!bg-paper !text-ink" : ""}`} />{STATUS_LABEL[s]}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={`reason-${p.id}`} className="mt-3 block text-[0.9375rem] text-soft">{status === "missing" ? "Why it matters" : "Note"}</label>
      <div className="grow-field boxed mt-1 text-[0.9375rem]" data-value={text}>
        <textarea id={`reason-${p.id}`} rows={1} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      {needsAnswer && <p id={`hint-${p.id}`} className="mt-3 text-soft">Type an answer to confirm this.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="submit" className={button.solid} disabled={needsAnswer}>Save</button>
        <button type="button" className={`${button.soft} !bg-paper hover:!bg-hair`} onClick={onCancel}>Cancel</button>
        <button type="button" className={`${button.text} ml-auto px-2`} onClick={onRemove}>Remove</button>
      </div>
    </form>
  );
}

export function ListActions({ add, onAdd, onUndo }: { add: string; onAdd: () => void; onUndo?: () => void }) {
  return (
    <div className="no-print mt-1">
      <div className="flex flex-wrap gap-x-6">
        <button type="button" className={button.text} onClick={onAdd}><Icon name="plus" /> {add}</button>
        {onUndo && <button type="button" className={button.text} onClick={onUndo}><Icon name="reset" /> Undo my edits</button>}
      </div>
      {onUndo && <p className="text-[0.9375rem] text-soft">You’ve edited this list, so it no longer updates by itself.</p>}
    </div>
  );
}
