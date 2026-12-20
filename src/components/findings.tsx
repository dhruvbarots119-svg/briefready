"use client";

import { useState } from "react";
import { FIELD } from "@/lib/engine/fields";
import type { FieldId, Point, Status, VagueFlag } from "@/lib/engine/types";
import { button, GrowField, Icon, RemoveButton, STATUS_LABEL, StatusDot } from "./ui";

const GROUPS: { status: Status; title: string; intro: string }[] = [
  { status: "missing", title: "Missing", intro: "Decisions the request doesn’t settle. Ask about these before you quote." },
  { status: "unclear", title: "Unclear", intro: "Mentioned, but not firm enough to build on." },
  { status: "confirmed", title: "Confirmed", intro: "Stated in the client’s own words. Safe to put in the brief." },
];

interface Props {
  points: Point[];
  vague: VagueFlag[];
  whys: Partial<Record<FieldId, string>>;
  open: string | null;
  onOpen: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onQuote: (id: string) => void;
  onSave: (id: string, patch: Partial<Point>, why?: string) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
  onVague: (vague: VagueFlag[]) => void;
}

export function Findings(props: Props) {
  const { points, vague, onVague, onHover, onQuote } = props;
  return (
    <div className="grid gap-12">
      {GROUPS.map((g) => {
        const mine = points.filter((p) => p.status === g.status);
        if (!mine.length && g.status !== "confirmed") return null;
        return (
          <section key={g.status} aria-labelledby={`group-${g.status}`}>
            <GroupHead id={`group-${g.status}`} title={g.title} intro={g.intro} />
            {mine.length ? (
              <ul className="mt-4 border-t border-hair">
                {mine.map((p) => <Row key={p.id} point={p} {...props} />)}
              </ul>
            ) : <p className="mt-4 border-t border-hair py-5 text-soft">Nothing is confirmed yet.</p>}
            {g.status === "confirmed" && (
              <button type="button" className={`${button.text} mt-3`} onClick={props.onAdd}><Icon name="plus" /> Add a feature</button>
            )}
          </section>
        );
      })}

      <section aria-labelledby="group-vague">
        <GroupHead id="group-vague" title="Vague words" intro={vague.length ? "These can’t be built, priced or tested as written." : "No vague words found in this request."} />
        {vague.length > 0 && (
          <ul className="mt-4 border-t border-hair">
            {vague.map((v) => (
              <li key={v.id} id={v.id} className="flex scroll-mt-40 items-start gap-3 border-b border-hair py-4" onMouseEnter={() => onHover(v.id)} onMouseLeave={() => onHover(null)}>
                <div className="min-w-0 flex-1">
                  <a href={`#mark-${v.id}`} onClick={(e) => { e.preventDefault(); onQuote(v.id); }} className="hl hl-vague text-lg font-medium">{v.quote}</a>
                  <GrowField className="mt-1 -ml-3 text-soft" label={`Why “${v.quote}” is vague`} value={v.why}
                    onChange={(why) => onVague(vague.map((x) => (x.id === v.id ? { ...x, why } : x)))} />
                </div>
                <RemoveButton label={`Remove vague word ${v.quote}`} onClick={() => onVague(vague.filter((x) => x.id !== v.id))} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function GroupHead({ id, title, intro }: { id: string; title: string; intro: string }) {
  return (
    <>
      <h3 id={id} className="text-2xl font-semibold tracking-[-0.02em]">{title}</h3>
      <p className="mt-1 text-soft">{intro}</p>
    </>
  );
}

function Row({ point: p, whys, open, onOpen, onHover, onQuote, onSave, onRemove }: Props & { point: Point }) {
  const expanded = open === p.id;
  const group = FIELD[p.field].label;
  const why = whys[p.field] ?? FIELD[p.field].why;
  const reason = p.status === "missing" ? why : p.note;
  const answer = p.detail.trim();
  return (
    <li id={p.id} className="scroll-mt-40 border-b border-hair" onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)}>
      <div className="flex items-start gap-4 py-4">
        <StatusDot status={p.status} className="mt-0.5 size-6" />
        <div className="min-w-0 flex-1">
          <p className="text-lg leading-7 font-medium">
            <span className="sr-only">{STATUS_LABEL[p.status]}: </span>{p.label}
            {answer && answer.toLowerCase() !== p.label.toLowerCase() && <span className="font-normal">: {answer}</span>}
            {p.label !== group && !answer && <span className="font-normal text-soft"> ({group.toLowerCase()})</span>}
          </p>
          {p.quote && (
            <p className="mt-1"><span className="text-soft">They said </span>
              <a href={`#mark-${p.id}`} onClick={(e) => { e.preventDefault(); onQuote(p.id); }} className={`hl hl-${p.status === "confirmed" ? "confirmed" : "unclear"}`}>“{p.quote}”</a>
            </p>
          )}
          {p.status !== "confirmed" && <p className="mt-1 text-soft">{reason}</p>}
        </div>
        <button id={`toggle-${p.id}`} type="button" aria-expanded={expanded} onClick={() => onOpen(expanded ? null : p.id)}
          className="press -mr-3 inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-3 text-base font-medium hover:bg-mist">
          {p.status === "confirmed" ? "Edit" : "Answer"}<span className="sr-only"> {p.label}</span>
          <Icon name="chevron" className={`size-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
        </button>
      </div>
      {expanded && <Editor point={p} reason={reason} onCancel={() => onOpen(null)} onRemove={() => onRemove(p.id)} onSave={(patch, w) => onSave(p.id, patch, w)} />}
    </li>
  );
}

function Editor({ point: p, reason, onSave, onCancel, onRemove }: {
  point: Point; reason: string; onSave: (patch: Partial<Point>, why?: string) => void; onCancel: () => void; onRemove: () => void;
}) {
  const [detail, setDetail] = useState(p.detail);
  const [status, setStatus] = useState<Status>(p.status);
  const [text, setText] = useState(reason);
  const custom = p.source === "user" && p.label === "New feature";
  const needsAnswer = status === "confirmed" && !detail.trim();

  function save() {
    const answer = detail.trim();
    const moved = status !== p.status;
    const patch: Partial<Point> = { status, detail: answer };
    if (custom && answer) patch.label = answer;
    if (moved) { patch.source = "user"; patch.note = status === "confirmed" ? "Confirmed by you." : "Status set by you."; }
    if (text !== reason && status !== "missing") patch.note = text;
    onSave(patch, text !== reason && status === "missing" ? text : undefined);
  }

  return (
    <form className="reveal mb-5 ml-0 rounded-2xl bg-mist p-4 sm:ml-10 sm:p-5" onSubmit={(e) => { e.preventDefault(); if (!needsAnswer) save(); }}
      onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}>
      <label htmlFor={`answer-${p.id}`} className="font-medium">{custom ? "Feature" : "Answer"}</label>
      <div className="grow-field boxed mt-1.5" data-value={detail || "Type what the client told you"}>
        {/* Typing an answer is how most people confirm a point, so select it for them. */}
        <textarea id={`answer-${p.id}`} autoFocus rows={1} value={detail} placeholder="Type what the client told you"
          aria-describedby={needsAnswer ? `hint-${p.id}` : undefined}
          onChange={(e) => { setDetail(e.target.value); if (!detail.trim() && e.target.value.trim()) setStatus("confirmed"); }} />
      </div>
      <fieldset className="mt-4">
        <legend className="font-medium">Status</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {(["confirmed", "unclear", "missing"] as const).map((s) => (
            <label key={s} className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-edge bg-paper pr-4 pl-2.5 has-checked:border-ink has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
              <input type="radio" name={`status-${p.id}`} value={s} checked={status === s} onChange={() => setStatus(s)} className="sr-only" />
              <StatusDot status={s} className={`size-6 ${s === "confirmed" && status === s ? "!bg-paper !text-ink" : ""}`} />{STATUS_LABEL[s]}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={`reason-${p.id}`} className="mt-4 block font-medium">{status === "missing" ? "Why it matters" : "Note"}</label>
      <div className="grow-field boxed mt-1.5" data-value={text}>
        <textarea id={`reason-${p.id}`} rows={1} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      {needsAnswer && <p id={`hint-${p.id}`} className="mt-3 text-soft">Type an answer to confirm this point.</p>}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="submit" className={button.solid} disabled={needsAnswer}>Save</button>
        <button type="button" className={`${button.soft} !bg-paper hover:!bg-hair`} onClick={onCancel}>Cancel</button>
        <button type="button" className={`${button.text} ml-auto px-2`} onClick={onRemove}>Remove</button>
      </div>
    </form>
  );
}
