"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { analyzeRequest } from "@/lib/engine/analyze";
import { allToMarkdown, briefToMarkdown, buildBrief, buildDecisions, buildDeliverables, buildQuestions, fieldStatuses, questionsToMarkdown, TBC } from "@/lib/engine/outputs";
import type { Analysis, Deliverable, FieldId, Point, Question } from "@/lib/engine/types";
import { SAMPLES } from "@/lib/samples";
import { analysisSchema, MAX_REQUEST, requestSchema } from "@/lib/schema";
import { Findings } from "./findings";
import { HeroDemo } from "./hero-demo";
import { RequestText } from "./request-text";
import { button, CopyButton, GrowField, Icon, RemoveButton, STATUS_LABEL } from "./ui";

type Item = Deliverable & { done?: boolean };
type Tab = "review" | "brief" | "questions";

/** Lists follow the points until the user edits them. From then on, the edited copy wins. */
interface Doc extends Analysis {
  key: number;
  example: boolean;
  brief: Partial<Record<FieldId, string>>;
  whys: Partial<Record<FieldId, string>>;
  deliverables?: Item[];
  questions?: Question[];
  edited: boolean;
}

const toDoc = (a: Analysis, key: number, example = false): Doc => ({ ...a, key, example, brief: {}, whys: {}, edited: false });
const EXAMPLE = SAMPLES.find((s) => s.id === "bakery")!;
const TABS: { id: Tab; label: string }[] = [{ id: "review", label: "Review" }, { id: "brief", label: "Brief" }, { id: "questions", label: "Questions" }];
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

/** Wait for React to paint, then act on an element that may have just appeared. */
const afterPaint = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));

export function Workspace() {
  const [text, setText] = useState("");
  const [doc, setDoc] = useState<Doc>(() => toDoc(analyzeRequest(EXAMPLE.text), 0, true));
  const [previous, setPrevious] = useState<Doc | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("review");
  const [open, setOpen] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const tabBar = useRef<HTMLDivElement>(null);

  const rows = buildBrief(doc.points).map((r) => {
    const own = doc.brief[r.field];
    return own === undefined ? { ...r, edited: false } : { ...r, value: own, resolved: !!own.trim() && own.trim() !== TBC, edited: true };
  });
  const deliverables: Item[] = doc.deliverables ?? buildDeliverables(doc.points);
  const questions = doc.questions ?? buildQuestions(doc.points, doc.vague);
  const decisions = buildDecisions(doc.points).map((d) => ({ ...d, why: doc.whys[d.field] ?? d.why }));
  const details = fieldStatuses(doc.points);
  const count = (s: Point["status"]) => details.filter((d) => d.status === s).length;

  const edit = (patch: Partial<Doc>) => setDoc((d) => ({ ...d, ...patch, edited: true }));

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
    setDoc(toDoc(result, doc.key + 1));
    setTab("review");
    setOpen(null);
    setActive(null);
    setPending(false);
    afterPaint(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
  }

  function showPoint(id: string) {
    setTab("review");
    setActive(id);
    afterPaint(() => {
      const row = document.getElementById(id);
      row?.scrollIntoView({ block: "center" });
      (document.getElementById(`toggle-${id}`) ?? row?.querySelector<HTMLElement>("a"))?.focus({ preventScroll: true });
    });
  }
  function showMark(id: string) {
    setActive(id);
    document.getElementById(`mark-${id}`)?.scrollIntoView({ block: "center" });
  }
  function goTo(next: Tab) {
    setTab(next);
    afterPaint(() => {
      document.getElementById(`tab-${next}`)?.focus({ preventScroll: true });
      tabBar.current?.scrollIntoView({ block: "start" });
    });
  }
  function onTabKey(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex((t) => t.id === tab) + step + TABS.length) % TABS.length].id;
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }
  function startOver(value: string) {
    setText(value);
    input.current?.focus({ preventScroll: true });
    input.current?.scrollIntoView({ block: "center" });
  }

  const unclear = count("unclear");
  const missing = count("missing");

  return (
    <>
      <a href="#results" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:m-3 focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-paper">Skip to the results</a>

      <header className="mx-auto max-w-6xl px-5 sm:px-8">
        <p className="py-5 text-lg font-semibold tracking-[-0.02em]">Brief<span className="ml-0.5 rounded-md bg-mark px-1.5 py-0.5">Ready</span></p>

        <div className="grid items-end gap-x-16 gap-y-10 pt-8 pb-10 sm:pt-14 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <h1 className="text-[2.75rem] leading-[1.04] font-semibold tracking-[-0.04em] sm:text-6xl lg:text-[4.25rem]">Find out what your client forgot to tell you.</h1>
            <p className="mt-5 max-w-[46ch] text-xl leading-8 text-soft">
              For freelancers and agencies. Paste a client’s message and get the missing details, a draft brief and the questions to send back, before you quote a price.
            </p>
          </div>
          <div className="hidden lg:block"><HeroDemo /></div>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); review(text); }} noValidate>
          <label htmlFor="request" className="sr-only">Your client’s message</label>
          <div className="rounded-[1.75rem] border border-edge bg-paper p-2 transition-shadow focus-within:border-ink focus-within:shadow-[0_18px_50px_-20px_rgb(0_0_0/0.35)]">
            <textarea
              ref={input} id="request" value={text} rows={3} maxLength={MAX_REQUEST}
              onChange={(e) => { setText(e.target.value); setError(""); }}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !pending) { e.preventDefault(); review(text); } }}
              placeholder="Paste your client’s email, message or call notes"
              aria-invalid={!!error} aria-describedby={error ? "request-error" : undefined}
              className="block w-full resize-y bg-transparent px-4 pt-3 text-xl leading-8 outline-none placeholder:text-soft"
            />
            <div className="flex items-center justify-between gap-4 pl-4">
              <p className="text-base text-soft">
                {error ? <span id="request-error" role="alert" className="rounded bg-mark px-1.5 py-0.5 font-medium text-ink">{error}</span>
                  : text.length > MAX_REQUEST * 0.8 ? `${(MAX_REQUEST - text.length).toLocaleString("en-IN")} characters left` : ""}
              </p>
              <button type="submit" disabled={pending} className="press inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-mark px-6 text-lg font-semibold text-ink hover:bg-[#ffc72e] disabled:opacity-60">
                {pending ? "Finding the gaps…" : "Find the gaps"}
              </button>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Sample messages">
            <span className="mr-1 text-soft">No message to hand? Try one:</span>
            {SAMPLES.map((s) => (
              <button key={s.id} type="button" disabled={pending} onClick={() => { setText(s.text); review(s.text); }} className="press min-h-10 rounded-full bg-mist px-4 text-base font-medium hover:bg-hair">{s.title}</button>
            ))}
          </div>
        </form>
        {/* On small screens the message box comes first. */}
        <div className="mt-14 lg:hidden"><HeroDemo /></div>
      </header>

      <main id="results" aria-busy={pending} className="mx-auto max-w-6xl px-5 pt-20 pb-24 sm:px-8 sm:pt-28">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 ref={heading} tabIndex={-1} className="scroll-mt-6 text-3xl font-semibold tracking-[-0.03em] outline-none sm:text-4xl">
            {doc.example ? "Here’s one a bakery owner sent" : "Here’s what we found"}
          </h2>
          <div className="flex flex-wrap gap-2">
            {previous && (
              <button type="button" className={button.soft} onClick={() => { setDoc(previous); setText(previous.request); setPrevious(null); }}><Icon name="reset" /> Restore my last edits</button>
            )}
            <CopyButton tone="soft" label="Copy all as Markdown" text={() => allToMarkdown(doc, { decisions, questions, rows, deliverables })} />
          </div>
        </div>

        <div className={`transition-opacity duration-200 ${pending ? "opacity-40" : ""}`}>
          <section aria-label="Verdict" className="on-black mt-6 rounded-[1.75rem] bg-ink p-6 text-paper sm:p-10">
            <p role="status" className="max-w-[24ch] text-3xl leading-tight font-semibold tracking-[-0.03em] sm:text-5xl sm:leading-[1.08]">
              {missing + unclear === 0 ? "Ready to start. Every key detail is settled."
                : <>Not ready to quote. <span className="text-mark">{missing + unclear} of {details.length}</span> key details are still open.</>}
            </p>
            <ul className="mt-8 flex flex-wrap gap-2" aria-label="Key details">
              {details.map((d, i) => {
                const target = doc.points.find((p) => p.field === d.field && p.status === d.status) ?? doc.points.find((p) => p.field === d.field && p.status !== "confirmed") ?? doc.points.find((p) => p.field === d.field);
                const tone = { confirmed: "bg-paper text-ink", unclear: "bg-mark text-ink", missing: "border border-dashed border-[#9a9a9a] text-paper hover:border-paper" }[d.status];
                return (
                  <li key={`${doc.key}-${d.field}`} className="arrive" style={{ "--i": i } as CSSProperties}>
                    <button type="button" disabled={!target} onClick={() => target && showPoint(target.id)} className={`press inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-base font-medium ${tone}`}>
                      {d.status !== "missing" && <Icon name={d.status === "confirmed" ? "check" : "question"} className="-ml-1 size-4" />}
                      {d.label}<span className="sr-only">: {STATUS_LABEL[d.status]}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-base text-[#b5b5b5]">
              <span className="inline-flex items-center gap-1.5"><Icon name="check" /> {count("confirmed")} confirmed</span>
              <span className="inline-flex items-center gap-1.5"><Icon name="question" /> {unclear} unclear</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full border border-dashed border-current" aria-hidden="true" /> {missing} missing</span>
            </p>
          </section>

          <div ref={tabBar} className="frost sticky top-0 z-20 -mx-5 mt-6 scroll-mt-0 px-5 py-3 sm:-mx-8 sm:px-8">
            <div role="tablist" aria-label="Results" onKeyDown={onTabKey} className="relative grid max-w-md grid-cols-3 rounded-full bg-mist p-1">
              <span aria-hidden="true" className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-ink transition-transform duration-300 ease-settle" style={{ transform: `translateX(${TABS.findIndex((t) => t.id === tab) * 100}%)` }} />
              {TABS.map((t) => (
                <button key={t.id} id={`tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)}
                  className={`relative min-h-11 rounded-full text-base font-medium transition-colors duration-200 ${tab === t.id ? "text-paper" : "text-ink"}`}>{t.label}</button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid items-start gap-x-14 gap-y-10 lg:grid-cols-[1fr_1.45fr]">
            <section aria-labelledby="original-title" className="rounded-[1.75rem] bg-mist p-6 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto">
              <div className="flex items-center justify-between gap-3">
                <h3 id="original-title" className="text-xl font-semibold tracking-[-0.02em]">What they sent</h3>
                <button type="button" className={button.text} onClick={() => startOver(doc.request)}>Edit</button>
              </div>
              <div className="mt-3"><RequestText text={doc.request} points={doc.points} vague={doc.vague} active={active} onSelect={showPoint} /></div>
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 border-t border-hair pt-4 text-base text-soft" aria-label="Key to highlights">
                <li><span className="hl hl-confirmed text-ink">Confirmed</span></li>
                <li><span className="hl hl-unclear px-1 text-ink">Unclear</span></li>
                <li><span className="hl hl-vague px-1 text-ink">Vague word</span></li>
              </ul>
            </section>

            <div className="min-w-0">
              <div id="panel-review" role="tabpanel" aria-labelledby="tab-review" hidden={tab !== "review"}>
                <Findings points={doc.points} vague={doc.vague} whys={doc.whys} open={open} onOpen={setOpen} onHover={setActive} onQuote={showMark}
                  onVague={(vague) => edit({ vague })}
                  onRemove={(id) => { edit({ points: doc.points.filter((p) => p.id !== id) }); setOpen(null); }}
                  onAdd={() => { const id = `p-${crypto.randomUUID()}`; edit({ points: [...doc.points, { id, field: "features", label: "New feature", status: "unclear", detail: "", note: "Added by you.", source: "user" }] }); setOpen(id); afterPaint(() => document.getElementById(id)?.scrollIntoView({ block: "center" })); }}
                  onSave={(id, patch, why) => {
                    const field = doc.points.find((p) => p.id === id)!.field;
                    edit({ points: doc.points.map((p) => (p.id === id ? { ...p, ...patch } : p)), ...(why === undefined ? {} : { whys: { ...doc.whys, [field]: why } }) });
                    setOpen(null);
                    afterPaint(() => document.getElementById(`toggle-${id}`)?.focus({ preventScroll: true }));
                  }} />
                <button type="button" className={`${button.solid} mt-12`} onClick={() => goTo("brief")}>Next: the brief <Icon name="arrow" /></button>
              </div>

              <div id="panel-brief" role="tabpanel" aria-labelledby="tab-brief" hidden={tab !== "brief"}>
                <PanelHead title="Draft brief" intro="Only confirmed details are filled in. Select any line to edit it.">
                  <CopyButton label="Copy brief" text={() => briefToMarkdown(rows, deliverables)} />
                </PanelHead>
                <dl className="mt-5 border-t border-hair">
                  {rows.map((r) => (
                    <div key={r.field} className="grid gap-x-4 border-b border-hair py-3 sm:grid-cols-[11rem_1fr]">
                      <dt className="pt-1.5 text-soft">{r.label}</dt>
                      <dd className="-ml-3 flex items-start sm:ml-0">
                        <GrowField className={`flex-1 text-lg ${r.value.trim() === TBC ? "text-soft" : "font-medium"}`} label={`Brief: ${r.label}`} value={r.value} placeholder={TBC}
                          onChange={(value) => edit({ brief: { ...doc.brief, [r.field]: value } })} />
                        {r.edited && (
                          <button type="button" className={button.icon} aria-label={`Undo edits to ${r.label}`} title="Undo edits"
                            onClick={() => { const brief = { ...doc.brief }; delete brief[r.field]; edit({ brief }); }}><Icon name="reset" /></button>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>

                <h3 className="mt-14 text-2xl font-semibold tracking-[-0.02em]">Deliverables</h3>
                <p className="mt-1 text-soft">What you’ll hand over. Tick items off as you finish them.</p>
                <ul className="mt-4 border-t border-hair">
                  {deliverables.map((d, i) => {
                    const change = (patch: Partial<Item>) => edit({ deliverables: deliverables.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                    return (
                      <li key={d.id} className="flex items-start gap-1 border-b border-hair py-2">
                        <label className="-ml-2.5 flex size-11 shrink-0 items-center justify-center"><input type="checkbox" className="size-5 cursor-pointer accent-ink" checked={!!d.done} onChange={(e) => change({ done: e.target.checked })} aria-label={`Done: ${d.text || "new item"}`} /></label>
                        <GrowField className={`flex-1 text-lg ${d.text.includes(TBC) ? "text-soft" : ""}`} label={`Deliverable ${i + 1}`} value={d.text} placeholder="Describe the deliverable" onChange={(t) => change({ text: t })} />
                        <RemoveButton label={`Remove deliverable ${d.text || i + 1}`} onClick={() => edit({ deliverables: deliverables.filter((_, j) => j !== i) })} />
                      </li>
                    );
                  })}
                </ul>
                <ListActions add="Add a deliverable" onAdd={() => edit({ deliverables: [...deliverables, { id: crypto.randomUUID(), text: "", resolved: true }] })}
                  onUndo={doc.deliverables && (() => edit({ deliverables: undefined }))} />
                <button type="button" className={`${button.solid} mt-10`} onClick={() => goTo("questions")}>Next: the questions <Icon name="arrow" /></button>
              </div>

              <div id="panel-questions" role="tabpanel" aria-labelledby="tab-questions" hidden={tab !== "questions"}>
                <PanelHead title="Questions to send back" intro="Most important first. Select any question to edit it.">
                  <CopyButton label="Copy questions" text={() => questionsToMarkdown(questions)} />
                </PanelHead>
                <ol className="mt-5 border-t border-hair">
                  {questions.map((q, i) => (
                    <li key={q.id} className="flex items-start gap-2 border-b border-hair py-4">
                      <span className="w-7 shrink-0 pt-1.5 text-xl font-semibold tabular-nums" aria-hidden="true">{i + 1}</span>
                      <GrowField className="flex-1 text-xl leading-8" label={`Question ${i + 1}`} value={q.text} placeholder="Type a question"
                        onChange={(t) => edit({ questions: questions.map((x, j) => (j === i ? { ...x, text: t } : x)) })} />
                      <RemoveButton label={`Remove question ${i + 1}`} onClick={() => edit({ questions: questions.filter((_, j) => j !== i) })} />
                    </li>
                  ))}
                </ol>
                <ListActions add="Add a question" onAdd={() => edit({ questions: [...questions, { id: crypto.randomUUID(), field: "extra", text: "" }] })}
                  onUndo={doc.questions && (() => edit({ questions: undefined }))} />
                <button type="button" className={`${button.soft} mt-10`} onClick={() => startOver("")}>Check another message</button>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-hair">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-10 gap-y-2 px-5 py-8 text-base text-soft sm:px-8">
          <p>{doc.engine === "rules+ai" ? "Checked by rules and AI." : "Checked by rules, not AI."} Nothing you paste is saved. Copy your brief before you refresh.</p>
          <p>Built with Claude Code for CodeUnited India 2026. <a href="https://github.com/dhruvbarots119-svg/briefready" className="font-medium text-ink underline underline-offset-4">Source on GitHub</a></p>
        </div>
      </footer>
    </>
  );
}

function PanelHead({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 flex-1 basis-64">
        <h3 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h3>
        <p className="mt-1 text-soft">{intro}</p>
      </div>
      {children}
    </div>
  );
}

function ListActions({ add, onAdd, onUndo }: { add: string; onAdd: () => void; onUndo?: () => void }) {
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-x-6">
        <button type="button" className={button.text} onClick={onAdd}><Icon name="plus" /> {add}</button>
        {onUndo && <button type="button" className={button.text} onClick={onUndo}><Icon name="reset" /> Undo list edits</button>}
      </div>
      {onUndo && <p className="text-base text-soft">You’ve edited this list, so it no longer updates from the review.</p>}
    </div>
  );
}
