"use client";

import { useRef, useState } from "react";
import { analyzeRequest } from "@/lib/engine/analyze";
import { FIELD } from "@/lib/engine/fields";
import { allToMarkdown, briefToMarkdown, buildBrief, buildDecisions, buildDeliverables, buildQuestions, questionsToMarkdown, TBC, type Decision } from "@/lib/engine/outputs";
import type { Analysis, Deliverable, FieldId, Point, Question, Status } from "@/lib/engine/types";
import { SAMPLES } from "@/lib/samples";
import { analysisSchema, MAX_REQUEST, requestSchema } from "@/lib/schema";
import { RequestText } from "./request-text";
import { buttonStyle, CopyButton, GrowField, Icon, Section, STATUS } from "./ui";

type Item = Deliverable & { done?: boolean };

/** Lists follow the points until the user edits them. From then on, the edited copy wins. */
interface Doc extends Analysis {
  example: boolean;
  brief: Partial<Record<FieldId, string>>;
  deliverables?: Item[];
  questions?: Question[];
  decisions?: Decision[];
  edited: boolean;
}

const toDoc = (a: Analysis, example = false): Doc => ({ ...a, example, brief: {}, edited: false });
const EXAMPLE = SAMPLES.find((s) => s.id === "bakery")!;
const NAV = [["points", "Points"], ["vague", "Vague terms"], ["decisions", "Decisions"], ["brief", "Brief"], ["deliverables", "Deliverables"], ["questions", "Questions"]];
const CLIENT_TIMEOUT = 12_000;

async function fetchReview(request: string): Promise<Analysis> {
  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ request }),
      signal: AbortSignal.timeout(CLIENT_TIMEOUT),
    });
    if (!res.ok) throw new Error(String(res.status));
    return analysisSchema.parse(await res.json());
  } catch {
    // Offline, rate limited or server down: the same rules run in the browser.
    return analyzeRequest(request);
  }
}

export function Workspace() {
  const [text, setText] = useState("");
  const [doc, setDoc] = useState<Doc>(() => toDoc(analyzeRequest(EXAMPLE.text), true));
  const [previous, setPrevious] = useState<Doc | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const rows = buildBrief(doc.points).map((r) => {
    const own = doc.brief[r.field];
    return own === undefined ? { ...r, edited: false } : { ...r, value: own, resolved: !!own.trim() && own.trim() !== TBC, edited: true };
  });
  const deliverables: Item[] = doc.deliverables ?? buildDeliverables(doc.points);
  const questions = doc.questions ?? buildQuestions(doc.points, doc.vague);
  const decisions = doc.decisions ?? buildDecisions(doc.points);
  const count = (s: Status) => doc.points.filter((p) => p.status === s).length;

  const edit = (patch: Partial<Doc>) => setDoc((d) => ({ ...d, ...patch, edited: true }));
  const editPoint = (id: string, patch: Partial<Point>) =>
    setDoc((d) => ({ ...d, edited: true, points: d.points.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

  async function review(request: string) {
    const parsed = requestSchema.safeParse({ request });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      input.current?.focus();
      return;
    }
    setError("");
    setPending(true);
    const result = await fetchReview(request);
    setPrevious(doc.edited ? doc : null);
    setDoc(toDoc(result));
    setPending(false);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
  }

  const briefMarkdown = () => briefToMarkdown(rows, deliverables);

  return (
    <>
      <a href="#results" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:m-2 focus:rounded-lg focus:bg-sheet focus:p-3">Skip to the review</a>
      <header className="bg-brand text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="flex items-center py-4 text-lg font-bold">
            Brief<span className="ml-0.5 rounded-sm bg-mark px-1 text-brand">Ready</span>
          </p>
          <div className="grid gap-x-12 gap-y-6 pt-4 pb-8 lg:grid-cols-[5fr_7fr] lg:pt-6 lg:pb-10">
            <div>
              <h1 className="text-3xl leading-tight font-bold sm:text-4xl">Turn a vague request into a clear brief</h1>
              <p className="mt-3 max-w-[48ch] text-[#d3dcec]">
                Paste what your client sent. You’ll see what is confirmed, what is unclear and what is missing, plus the questions to ask before work starts.
              </p>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); review(text); }} noValidate>
              <label htmlFor="request" className="font-semibold">Client request</label>
              <textarea
                ref={input} id="request" value={text} rows={5} maxLength={MAX_REQUEST}
                onChange={(e) => { setText(e.target.value); setError(""); }}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !pending) { e.preventDefault(); review(text); } }}
                placeholder="Paste an email, message or notes from a call"
                aria-invalid={!!error} aria-describedby={error ? "request-error request-count" : "request-count"}
                className="mt-2 block w-full resize-y rounded-lg border border-transparent bg-sheet p-3 text-ink placeholder:text-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-mark"
              />
              {error && <p id="request-error" role="alert" className="mt-2 font-semibold text-mark">{error}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-mark px-5 font-bold text-brand-deep transition-colors hover:bg-[#ffe08a] focus-visible:outline-white disabled:bg-[#c9d2df]">
                  {pending ? "Reviewing…" : "Review request"}
                </button>
                <span id="request-count" className="text-sm text-[#d3dcec]">{text.length.toLocaleString("en-IN")} of {MAX_REQUEST.toLocaleString("en-IN")} characters</span>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Sample requests">
                <span className="mr-1 text-sm text-[#d3dcec]">Or try a sample:</span>
                {SAMPLES.map((s) => (
                  <button key={s.id} type="button" disabled={pending} onClick={() => { setText(s.text); review(s.text); }}
                    className="min-h-10 rounded-lg border border-[#8497b8] px-3 text-sm font-semibold transition-colors hover:border-white hover:bg-white/10 focus-visible:outline-mark">
                    {s.title}
                  </button>
                ))}
              </div>
            </form>
          </div>
        </div>
      </header>

      <main id="results" aria-busy={pending}>
        <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 ref={heading} tabIndex={-1} className="scroll-mt-20 text-2xl font-bold outline-none">
                {doc.example ? `Example review: ${EXAMPLE.title.toLowerCase()}` : "Your review"}
              </h2>
              <p className="mt-1 text-soft" role="status">
                {pending ? "Reviewing the request…" : `${count("confirmed")} confirmed, ${count("unclear")} unclear, ${count("missing")} missing. ${doc.engine === "rules+ai" ? "Checked by rules and AI." : "Checked by rules."}`}
                {!pending && doc.example && " Review your own request to replace it."}
              </p>
            </div>
            {previous && (
              <button type="button" className={buttonStyle.quiet} onClick={() => { setDoc(previous); setText(previous.request); setPrevious(null); }}>
                <Icon name="reset" /> Restore my edited review
              </button>
            )}
          </div>
        </div>

        <div className="z-20 mt-4 md:sticky md:top-0 border-y border-line bg-sheet">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 px-4 sm:px-6">
            <nav aria-label="Review sections" className="-ml-2 hidden md:block">
              <ul className="flex">
                {NAV.map(([id, label]) => (
                  <li key={id}><a href={`#${id}`} className="flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-soft hover:text-ink hover:underline hover:underline-offset-4 lg:px-2.5">{label}</a></li>
                ))}
              </ul>
            </nav>
            <div className="flex flex-wrap gap-2 py-2">
              <CopyButton label="Copy brief" text={briefMarkdown} />
              <CopyButton label="Copy questions" text={() => questionsToMarkdown(questions)} />
              <CopyButton primary label="Copy all as Markdown" text={() => allToMarkdown(doc, { decisions, questions, rows, deliverables })} />
            </div>
          </div>
        </div>

        <div className={`mx-auto grid max-w-7xl items-start gap-6 px-4 py-6 transition-opacity sm:px-6 lg:grid-cols-[5fr_7fr] ${pending ? "opacity-50" : ""}`}>
          <section aria-labelledby="original-title" className="rounded-xl border border-line bg-sheet lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
            <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-6">
              <h2 id="original-title" className="text-lg font-bold">Original request</h2>
              <button type="button" className={buttonStyle.quiet} onClick={() => { setText(doc.request); input.current?.focus(); input.current?.scrollIntoView({ block: "center" }); }}>Edit request</button>
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 px-4 pt-3 text-sm text-soft sm:px-6" aria-label="Key to highlights">
              <li><span className="hl hl-confirmed text-ink">Confirmed</span></li>
              <li><span className="hl hl-unclear text-ink">Unclear</span></li>
              <li><span className="hl hl-vague text-ink">Vague term</span></li>
              <li>Select a phrase to see its point.</li>
            </ul>
            <div className="px-4 pt-3 pb-6 sm:px-6"><RequestText text={doc.request} points={doc.points} vague={doc.vague} active={active} /></div>
          </section>

          <div className="grid min-w-0 gap-6">
            <Section id="points" title="Points found" intro="Change a status or type an answer, and the brief, decisions and questions update with it."
              actions={<button type="button" className={buttonStyle.quiet} onClick={() => edit({ points: [...doc.points, { id: `p-${crypto.randomUUID()}`, field: "features", label: "New feature", status: "missing", detail: "", note: "Added by you.", source: "user" }] })}><Icon name="plus" /> Add feature</button>}>
              <ul className="divide-y divide-line border-t border-line">
                {(["confirmed", "unclear", "missing"] as const).flatMap((s) => doc.points.filter((p) => p.status === s)).map((p) => (
                  <PointRow key={p.id} point={p} onEdit={(patch) => editPoint(p.id, patch)} onHover={setActive}
                    onRemove={() => edit({ points: doc.points.filter((x) => x.id !== p.id) })} />
                ))}
              </ul>
            </Section>

            <Section id="vague" title="Vague terms" intro={doc.vague.length ? "These words can’t be built, priced or tested as written." : undefined}>
              {doc.vague.length ? (
                <ul className="divide-y divide-line border-t border-line">
                  {doc.vague.map((v) => (
                    <li key={v.id} id={v.id} className="row grid scroll-mt-20 grid-cols-[1fr_auto] gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[9rem_1fr_auto] sm:px-6" onMouseEnter={() => setActive(v.id)} onMouseLeave={() => setActive(null)}>
                      <a href={`#mark-${v.id}`} className="hl hl-vague self-start justify-self-start font-semibold sm:mt-1">{v.quote}</a>
                      <GrowField className="order-3 col-span-2 text-sm sm:order-none sm:col-span-1" label={`Why “${v.quote}” is vague`} value={v.why}
                        onChange={(why) => edit({ vague: doc.vague.map((x) => (x.id === v.id ? { ...x, why } : x)) })} />
                      <RemoveButton label={`Remove vague term ${v.quote}`} onClick={() => edit({ vague: doc.vague.filter((x) => x.id !== v.id) })} />
                    </li>
                  ))}
                </ul>
              ) : <Empty>No vague terms found in this request.</Empty>}
            </Section>

            <Section id="decisions" title="Decisions still open" intro={decisions.length ? "The request doesn’t settle these. They’re in the order to raise them." : undefined}>
              {decisions.length ? (
                <ul className="divide-y divide-line border-t border-line">
                  {decisions.map((d, i) => (
                    <li key={d.field} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[9rem_1fr_auto] sm:px-6">
                      <span className="self-center font-semibold sm:self-start sm:pt-1">{d.label}</span>
                      <GrowField className="order-3 col-span-2 text-sm sm:order-none sm:col-span-1" label={`Why ${d.label.toLowerCase()} matters`} value={d.why}
                        onChange={(why) => edit({ decisions: decisions.map((x, j) => (j === i ? { ...x, why } : x)) })} />
                      <RemoveButton label={`Remove decision ${d.label}`} onClick={() => edit({ decisions: decisions.filter((_, j) => j !== i) })} />
                    </li>
                  ))}
                </ul>
              ) : <Empty>Every key decision is settled.</Empty>}
              {doc.decisions && <FollowAgain onClick={() => edit({ decisions: undefined })} />}
            </Section>

            <Section id="brief" title="Draft brief" intro="Built from confirmed points only. Anything else stays “To be confirmed”.">
              <dl className="divide-y divide-line border-t border-line">
                {rows.map((r) => (
                  <div key={r.field} className="grid gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[9rem_1fr] sm:px-6">
                    <dt className="flex items-start justify-between gap-2 font-semibold sm:pt-1">{r.label}</dt>
                    <dd className="flex items-start gap-1">
                      <GrowField className={`flex-1 ${r.resolved ? "" : "text-warn"}`} label={`Brief: ${r.label}`} value={r.value} placeholder={TBC}
                        onChange={(value) => edit({ brief: { ...doc.brief, [r.field]: value } })} />
                      {r.edited && (
                        <button type="button" className={buttonStyle.icon} aria-label={`Undo edits to ${r.label}`} title="Undo edits"
                          onClick={() => { const brief = { ...doc.brief }; delete brief[r.field]; edit({ brief }); }}><Icon name="reset" /></button>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </Section>

            <Section id="deliverables" title="Deliverables checklist"
              actions={<button type="button" className={buttonStyle.quiet} onClick={() => edit({ deliverables: [...deliverables, { id: crypto.randomUUID(), text: "", resolved: true }] })}><Icon name="plus" /> Add item</button>}>
              <ul className="divide-y divide-line border-t border-line">
                {deliverables.map((d, i) => {
                  const change = (patch: Partial<Item>) => edit({ deliverables: deliverables.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                  return (
                    <li key={d.id} className="flex items-start gap-2 px-4 py-2.5 sm:px-6">
                      <label className="flex size-9 shrink-0 items-center justify-center">
                        <input type="checkbox" className="size-5 accent-brand" checked={!!d.done} onChange={(e) => change({ done: e.target.checked })} aria-label={`Done: ${d.text || "new item"}`} />
                      </label>
                      <GrowField className={`flex-1 ${d.text.includes(TBC) ? "text-warn" : ""}`} label={`Deliverable ${i + 1}`} value={d.text} placeholder="Describe the deliverable" onChange={(t) => change({ text: t })} />
                      <RemoveButton label={`Remove deliverable ${d.text || i + 1}`} onClick={() => edit({ deliverables: deliverables.filter((_, j) => j !== i) })} />
                    </li>
                  );
                })}
              </ul>
              {doc.deliverables && <FollowAgain onClick={() => edit({ deliverables: undefined })} />}
            </Section>

            <Section id="questions" title="Questions for the client" intro="Deadline, scope and budget come first. Style comes last."
              actions={<button type="button" className={buttonStyle.quiet} onClick={() => edit({ questions: [...questions, { id: crypto.randomUUID(), field: "extra", text: "" }] })}><Icon name="plus" /> Add question</button>}>
              <ol className="divide-y divide-line border-t border-line">
                {questions.map((q, i) => (
                  <li key={q.id} className="flex items-start gap-2 px-4 py-2.5 sm:px-6">
                    <span className="w-6 shrink-0 pt-1.5 text-right font-semibold text-soft tabular-nums" aria-hidden="true">{i + 1}.</span>
                    <GrowField className="flex-1" label={`Question ${i + 1}`} value={q.text} placeholder="Type a question"
                      onChange={(t) => edit({ questions: questions.map((x, j) => (j === i ? { ...x, text: t } : x)) })} />
                    <RemoveButton label={`Remove question ${i + 1}`} onClick={() => edit({ questions: questions.filter((_, j) => j !== i) })} />
                  </li>
                ))}
              </ol>
              {doc.questions && <FollowAgain onClick={() => edit({ questions: undefined })} />}
            </Section>
          </div>
        </div>
      </main>

      <footer className="border-t border-line bg-sheet">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-x-8 gap-y-2 px-4 py-6 text-sm text-soft sm:px-6">
          <p>BriefReady doesn’t save requests. A refresh clears your edits, so copy your brief first.</p>
          <p>
            Built with Claude Code for CodeUnited India 2026.{" "}
            <a href="https://github.com/dhruvbarots119-svg/briefready" className="font-semibold text-brand underline underline-offset-4">Source and README on GitHub</a>
          </p>
        </div>
      </footer>
    </>
  );
}

function PointRow({ point: p, onEdit, onRemove, onHover }: { point: Point; onEdit: (patch: Partial<Point>) => void; onRemove: () => void; onHover: (id: string | null) => void }) {
  const tone = STATUS[p.status];
  const group = FIELD[p.field].label;
  return (
    <li id={p.id} className="row grid scroll-mt-20 grid-cols-[1fr_auto] gap-x-3 gap-y-2 px-4 py-3.5 sm:grid-cols-[9rem_1fr_auto] sm:px-6" onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)}>
      <span className={`relative inline-flex h-8 items-center gap-1.5 self-start justify-self-start rounded-md pr-1 pl-2 text-sm font-semibold ${tone.tone}`}>
        <Icon name={tone.icon} />
        <select aria-label={`Status of ${p.label}`} value={p.status} className="h-8 rounded-md bg-transparent pr-1 font-semibold"
          onChange={(e) => { const status = e.target.value as Status; onEdit({ status, source: "user", note: status === "confirmed" ? "Confirmed by you." : "Status set by you." }); }}>
          {(["confirmed", "unclear", "missing"] as const).map((s) => <option key={s} value={s} className="bg-sheet text-ink">{STATUS[s].label}</option>)}
        </select>
      </span>
      <div className="order-3 col-span-2 min-w-0 sm:order-none sm:col-span-1">
        <p className="font-semibold">{p.label}{p.label !== group && <span className="font-normal text-soft"> ({group.toLowerCase()})</span>}</p>
        <GrowField className="mt-1 -ml-2" label={`Answer for ${p.label}`} value={p.detail} onChange={(detail) => onEdit({ detail })}
          placeholder={p.status === "confirmed" ? "Type the confirmed answer to add it to the brief" : "Add the client’s answer"} />
        {p.quote && (
          <p className="mt-1.5 text-sm">
            <span className="text-soft">From the request: </span>
            <a href={`#mark-${p.id}`} className={`hl hl-${p.status === "confirmed" ? "confirmed" : "unclear"}`}>“{p.quote}”</a>
          </p>
        )}
        <p className="mt-1 text-sm text-soft">{p.note}</p>
      </div>
      <RemoveButton label={`Remove ${p.label}`} onClick={onRemove} />
    </li>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className={`${buttonStyle.icon} justify-self-end`} aria-label={label} title="Remove" onClick={onClick}><Icon name="trash" /></button>;
}

function FollowAgain({ onClick }: { onClick: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm text-soft sm:px-6">
      <span>You’ve edited this list, so it no longer updates from the points.</span>
      <button type="button" className={buttonStyle.quiet} onClick={onClick}><Icon name="reset" /> Undo list edits</button>
    </div>
  );
}

function Empty({ children }: { children: string }) {
  return <p className="border-t border-line px-4 py-5 text-soft sm:px-6">{children}</p>;
}
