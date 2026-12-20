"use client";

import { useState, type KeyboardEvent } from "react";
import { FIELD, QUESTION_ORDER } from "@/lib/engine/fields";
import type { FieldId, Point, Status, VagueFlag } from "@/lib/engine/types";
import { button, GrowField, Icon, RemoveButton, STATUS_LABEL, StatusDot } from "./ui";

interface Props {
  points: Point[];
  whys: Partial<Record<FieldId, string>>;
  open: string | null;
  onOpen: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onQuote: (id: string) => void;
  onAnswer: (id: string, patch: Partial<Point>) => void;
  onSave: (id: string, patch: Partial<Point>, why?: string) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
}

/** Everything still undecided, with a box for each answer, then what the client already made clear. */
export function Findings(props: Props) {
  const { points } = props;
  // Answered rows stay where they are, so the list never jumps while someone is typing down it.
  const [first] = useState(() => new Map(points.map((p) => [p.id, p])));
  const asked = (p: Point) => p.status !== "confirmed" || (first.has(p.id) && first.get(p.id)!.status !== "confirmed");
  const rank = (p: Point) => QUESTION_ORDER.indexOf(p.field);
  const toDecide = points.filter(asked).sort((a, b) => rank(a) - rank(b));
  const clear = points.filter((p) => !asked(p));
  const waiting = toDecide.filter((p) => p.status !== "confirmed").length;

  return (
    <>
      <section aria-labelledby="group-open">
        <h3 id="group-open" className="text-xl font-medium tracking-[-0.02em]">{waiting ? `Still to decide (${waiting})` : "Everything is decided"}</h3>
        <p className="mt-1 text-soft">{waiting ? "Type what your client tells you. It goes straight into the brief." : "Your brief is complete and ready to share."}</p>
        <ul className="mt-4 border-t border-hair">
          {toDecide.map((p) => <OpenRow key={p.id} point={p} original={first.get(p.id)} {...props} />)}
        </ul>
      </section>
      <section aria-labelledby="group-clear" className="mt-10">
        <h3 id="group-clear" className="text-xl font-medium tracking-[-0.02em]">Already clear{clear.length > 0 && ` (${clear.length})`}</h3>
        <p className="mt-1 text-soft">{clear.length ? "Confirmed in your client’s own words." : "Your client hasn’t confirmed anything yet."}</p>
        {clear.length > 0 && <ul className="mt-4 border-t border-hair">{clear.map((p) => <ClearRow key={p.id} point={p} {...props} />)}</ul>}
        <button type="button" className={`${button.text} mt-3`} onClick={props.onAdd}><Icon name="plus" /> Add a feature</button>
      </section>
    </>
  );
}

function StatusTag({ status }: { status: Status }) {
  const tone = { confirmed: "bg-ink text-paper", unclear: "bg-mark", missing: "border border-dashed border-edge text-soft" }[status];
  return <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-sm font-medium ${tone}`}>{STATUS_LABEL[status]}</span>;
}

function Quote({ point: p, onQuote }: { point: Point; onQuote: (id: string) => void }) {
  return <a href={`#mark-${p.id}`} onClick={(e) => { e.preventDefault(); onQuote(p.id); }} className={`hl hl-${p.status === "confirmed" ? "confirmed" : "unclear"}`}>“{p.quote}”</a>;
}

function MoreButton({ point: p, expanded, onOpen }: { point: Point; expanded: boolean; onOpen: Props["onOpen"] }) {
  return (
    <button id={`toggle-${p.id}`} type="button" aria-expanded={expanded} aria-label={`More options for ${p.label}`} title="More options" onClick={() => onOpen(expanded ? null : p.id)} className={button.icon}>
      <Icon name="chevron" className={`size-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
    </button>
  );
}

function OpenRow({ point: p, original, whys, open, onOpen, onHover, onQuote, onAnswer, onSave, onRemove }: Props & { point: Point; original?: Point }) {
  const expanded = open === p.id, group = FIELD[p.field].label, done = p.status === "confirmed";
  const why = whys[p.field] ?? FIELD[p.field].why;
  return (
    <li id={p.id} className="scroll-mt-28 border-b border-hair" onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)}>
      <div className="flex items-start gap-1 py-4">
        <div className="grid min-w-0 flex-1 gap-x-5 gap-y-3 sm:grid-cols-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <label htmlFor={`quick-${p.id}`} className="font-medium">{p.label}{p.label !== group && <span className="font-normal text-soft"> ({group.toLowerCase()})</span>}</label>
              <StatusTag status={p.status} />
            </div>
            {p.quote && <p className="mt-1.5"><span className="text-soft">They said </span><Quote point={p} onQuote={onQuote} /></p>}
            <p className="mt-1 text-[0.9375rem] leading-snug text-soft">{p.status === "unclear" ? p.note : why}</p>
          </div>
          {!expanded && (
            <AnswerField key={done ? p.detail : "open"} id={`quick-${p.id}`} value={done ? p.detail : ""}
              onCommit={(detail) => onAnswer(p.id, detail
                ? { detail, status: "confirmed", source: "user", note: "Confirmed by you." }
                // Clearing an answer puts the point back as the review found it.
                : original ? { detail: original.detail, status: original.status, source: original.source, note: original.note } : { detail: "", status: "unclear" })} />
          )}
        </div>
        <MoreButton point={p} expanded={expanded} onOpen={onOpen} />
      </div>
      {expanded && <Editor point={p} reason={p.status === "missing" ? why : p.note} onCancel={() => onOpen(null)} onRemove={() => onRemove(p.id)} onSave={(patch, w) => onSave(p.id, patch, w)} />}
    </li>
  );
}

/** Saves when you press Enter or move on. Enter also jumps to the next empty answer. */
function AnswerField({ id, value, onCommit }: { id: string; value: string; onCommit: (text: string) => void }) {
  const [draft, setDraft] = useState(value);
  const commit = () => { if (draft.trim() !== value.trim()) onCommit(draft.trim()); };
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Escape") setDraft(value);
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const all = [...document.querySelectorAll<HTMLTextAreaElement>("[data-answer]")];
    const next = all.slice(all.indexOf(e.currentTarget) + 1).find((el) => !el.value.trim());
    if (next) next.focus();
    else e.currentTarget.blur();
  }
  return (
    <div className={`grow-field answer self-start ${value ? "answered" : ""}`} data-value={draft || "Type their answer"}>
      <textarea id={id} data-answer rows={1} value={draft} placeholder="Type their answer" enterKeyHint="next"
        onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={onKeyDown} />
      {value && <Icon name="check" className="pointer-events-none absolute top-3.5 right-3 size-4" />}
    </div>
  );
}

function ClearRow({ point: p, open, onOpen, onHover, onQuote, onSave, onRemove }: Props & { point: Point }) {
  const expanded = open === p.id, answer = p.detail.trim();
  return (
    <li id={p.id} className="scroll-mt-28 border-b border-hair" onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)}>
      <div className="flex items-start gap-3 py-3">
        <StatusDot status="confirmed" className="mt-2 size-6" />
        <div className="min-w-0 flex-1 py-1.5">
          <p><span className="sr-only">Confirmed: </span><span className="font-medium">{p.label}</span>{answer && answer.toLowerCase() !== p.label.toLowerCase() && `: ${answer}`}</p>
          {p.quote && <p className="mt-0.5 text-[0.9375rem]"><span className="text-soft">They said </span><Quote point={p} onQuote={onQuote} /></p>}
        </div>
        <MoreButton point={p} expanded={expanded} onOpen={onOpen} />
      </div>
      {expanded && <Editor point={p} reason={p.note} onCancel={() => onOpen(null)} onRemove={() => onRemove(p.id)} onSave={(patch, w) => onSave(p.id, patch, w)} />}
    </li>
  );
}

/** Words that sound like an instruction but can't be priced, each with the reason. */
export function VagueWords({ vague, onVague, onHover, onQuote }: { vague: VagueFlag[]; onVague: (vague: VagueFlag[]) => void; onHover: (id: string | null) => void; onQuote: (id: string) => void }) {
  if (!vague.length) return null;
  return (
    <section aria-labelledby="group-vague" className="mt-6 border-t border-hair pt-5">
      <h3 id="group-vague" className="font-medium">Vague words to watch</h3>
      <ul className="mt-2">
        {vague.map((v) => (
          <li key={v.id} id={v.id} className="flex scroll-mt-28 items-start gap-1 py-1.5" onMouseEnter={() => onHover(v.id)} onMouseLeave={() => onHover(null)}>
            <div className="min-w-0 flex-1">
              <a href={`#mark-${v.id}`} onClick={(e) => { e.preventDefault(); onQuote(v.id); }} className="hl hl-vague font-medium">{v.quote}</a>
              <GrowField className="-ml-3 text-[0.9375rem] leading-snug text-soft" label={`Why “${v.quote}” is vague`} value={v.why}
                onChange={(why) => onVague(vague.map((x) => (x.id === v.id ? { ...x, why } : x)))} />
            </div>
            <RemoveButton label={`Remove vague word ${v.quote}`} onClick={() => onVague(vague.filter((x) => x.id !== v.id))} />
          </li>
        ))}
      </ul>
    </section>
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
    <form className="reveal mb-5 rounded-2xl bg-mist p-4 sm:p-5" onSubmit={(e) => { e.preventDefault(); if (!needsAnswer) save(); }}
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
