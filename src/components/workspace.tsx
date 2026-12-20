"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { analyzeRequest } from "@/lib/engine/analyze";
import { allToMarkdown, briefToMarkdown, buildBrief, buildDecisions, buildDeliverables, buildQuestions, fieldStatuses, questionsToMarkdown, REPLY_INTRO, replyText, TBC } from "@/lib/engine/outputs";
import type { Analysis, Deliverable, FieldId, Question } from "@/lib/engine/types";
import { analysisSchema, requestSchema } from "@/lib/schema";
import { Compose } from "./compose";
import { Findings } from "./findings";
import { NameBadge } from "./name-badge";
import { calmMotion } from "./plane";
import { PlanePointer } from "./plane-pointer";
import { RequestText } from "./request-text";
import { Sky } from "./sky";
import { button, CopyButton, GrowField, Icon, RemoveButton, STATUS_LABEL } from "./ui";

type Item = Deliverable & { done?: boolean };
type Tab = "reply" | "review" | "brief";
type Phase = "idle" | "folding" | "working" | "done";

/** Lists follow the points until the user edits them. From then on, the edited copy wins. */
interface Doc extends Analysis {
  key: number;
  example: boolean;
  intro: string;
  brief: Partial<Record<FieldId, string>>;
  whys: Partial<Record<FieldId, string>>;
  deliverables?: Item[];
  questions?: Question[];
}

const TABS: { id: Tab; label: string }[] = [{ id: "reply", label: "Your reply" }, { id: "review", label: "What they said" }, { id: "brief", label: "Full brief" }];
const STAGES = ["Reading the message", "Looking for a date", "Looking for a budget", "Writing your questions"];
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
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Workspace() {
  const [text, setText] = useState("");
  const [doc, setDoc] = useState<Doc | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState(0);
  const [error, setError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const runs = useRef(0);

  async function send(request: string, example: boolean) {
    const parsed = requestSchema.safeParse({ request });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      input.current?.focus();
      return;
    }
    const calm = calmMotion(), key = ++runs.current;
    setError("");
    setText(request);
    const pending = fetchReview(request);
    setPhase("folding");
    await wait(calm ? 0 : 900);
    setPhase("working");
    window.scrollTo({ top: 0 });
    for (let i = 0; i < STAGES.length; i++) {
      setStage(i);
      await wait(calm ? 250 : 600);
    }
    const result = await pending;
    setDoc({ ...result, key, example, intro: REPLY_INTRO, brief: {}, whys: {} });
    setPhase("done");
    afterPaint(() => document.getElementById("result-title")?.focus({ preventScroll: true }));
  }

  function back(value: string) {
    window.speechSynthesis?.cancel();
    setText(value);
    setPhase("idle");
    window.scrollTo({ top: 0 });
    afterPaint(() => input.current?.focus({ preventScroll: true }));
  }

  return (
    <div className="flex min-h-svh flex-col">
      <Sky mood={phase === "working" ? "working" : phase === "done" ? "done" : "idle"} />
      <PlanePointer />
      <header className="px-5 pt-5"><NameBadge /></header>

      <main className="flex grow flex-col px-5 sm:px-8">
        {(phase === "idle" || phase === "folding") && (
          <div className="my-auto py-8 text-center sm:py-10">
            <h1 className="mx-auto max-w-[13ch] text-[2.75rem] leading-[1.02] font-medium tracking-[-0.045em] sm:text-7xl">What should you ask your client?</h1>
            <p className="mx-auto mt-5 mb-10 max-w-[37ch] text-xl leading-8 text-[#3d3d3d]">
              For freelancers and small studios. Paste a client’s message and we’ll write the questions to send back before you give a price.
            </p>
            <Compose value={text} onChange={(v) => { setText(v); setError(""); }} onSubmit={send} error={error} onError={setError} folding={phase === "folding"} inputRef={input} />
            {doc && phase === "idle" && <button type="button" className={button.text} onClick={() => { setText(doc.request); setPhase("done"); }}><Icon name="reset" /> Go back to my last reply</button>}
          </div>
        )}
        {phase === "working" && (
          <div className="m-auto py-24 text-center" role="status">
            <p key={stage} className="reveal rounded-2xl bg-paper px-5 py-2 text-4xl font-medium tracking-[-0.04em] sm:text-5xl">{STAGES[stage]}…</p>
          </div>
        )}
        {phase === "done" && doc && <Results key={doc.key} doc={doc} setDoc={(patch) => setDoc((d) => d && { ...d, ...patch })} onBack={back} />}
      </main>

      <Steps current={phase === "done" ? 2 : phase === "working" ? 1 : 0} />
      <footer className="px-5 pb-6 text-center text-base text-soft">
        <p className="mx-auto w-fit rounded-xl bg-paper px-3 py-1">
          {doc?.engine === "rules+ai" ? "Checked by rules and AI. " : "Checked by rules, not AI. "}Nothing you paste is saved.{" "}
          <a href="https://github.com/dhruvbarots119-svg/briefready" className="font-medium text-ink underline underline-offset-4">Source on GitHub</a>
        </p>
      </footer>
    </div>
  );
}

function Steps({ current }: { current: number }) {
  const steps = [["paste", "Paste your client’s message"], ["find", "We find what’s missing"], ["send", "Send the questions back"]] as const;
  return (
    <ol aria-label="How it works" className="mx-auto mb-4 flex flex-col items-center gap-x-4 gap-y-1 px-5 sm:flex-row sm:flex-wrap sm:justify-center">
      {steps.map(([icon, label], i) => (
        <li key={label} aria-current={i === current ? "step" : undefined}
          className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 transition-colors duration-300 ${i === current ? "bg-ink text-paper" : "bg-paper text-soft"}`}>
          <Icon name={i < current ? "check" : icon} className="size-4.5" />{label}
        </li>
      ))}
    </ol>
  );
}

function Results({ doc, setDoc, onBack }: { doc: Doc; setDoc: (patch: Partial<Doc>) => void; onBack: (value: string) => void }) {
  const [tab, setTab] = useState<Tab>("reply");
  const [open, setOpen] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);

  const rows = buildBrief(doc.points).map((r) => {
    const own = doc.brief[r.field];
    return own === undefined ? { ...r, edited: false } : { ...r, value: own, resolved: !!own.trim() && own.trim() !== TBC, edited: true };
  });
  const deliverables: Item[] = doc.deliverables ?? buildDeliverables(doc.points);
  const questions = doc.questions ?? buildQuestions(doc.points, doc.vague);
  const decisions = buildDecisions(doc.points).map((d) => ({ ...d, why: doc.whys[d.field] ?? d.why }));
  const details = fieldStatuses(doc.points);
  const left = details.filter((d) => d.status !== "confirmed").length;
  const reply = () => replyText(questions, doc.intro);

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
  function onTabKey(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex((t) => t.id === tab) + step + TABS.length) % TABS.length].id;
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }
  function listen() {
    if (!window.speechSynthesis) return;
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
    const u = new SpeechSynthesisUtterance(reply());
    u.lang = "en-IN";
    u.rate = 0.95;
    speechSynthesis.speak(u);
  }

  const sheet = "rounded-[1.5rem] border border-[#c9c9c9] bg-paper p-5 shadow-[0_22px_50px_-24px_rgb(0_0_0/0.4)] sm:p-8";
  return (
    <div className={`mx-auto w-full pt-8 pb-14 ${tab === "reply" ? "max-w-3xl" : "max-w-6xl"}`}>
      <div className="text-center">
        <h1 id="result-title" tabIndex={-1} className="text-[2.6rem] leading-[1.03] font-medium tracking-[-0.045em] outline-none sm:text-6xl">
          {left ? "Your reply is ready" : "Nothing is missing"}
        </h1>
        <p className="mx-auto mt-3 max-w-[44ch] text-xl leading-8">
          {doc.example && "This is an example. "}
          {left ? <>This client left out <b className="rounded-md bg-mark px-1.5 py-0.5 font-semibold">{left} of {details.length}</b> things you need to know.</> : "Every key detail is settled. You can give a price."}
        </p>
      </div>

      <div role="tablist" aria-label="Results" onKeyDown={onTabKey} className="sticky top-3 z-20 mx-auto mt-7 grid max-w-lg grid-cols-3 rounded-full border border-[#c9c9c9] bg-paper p-1 shadow-[0_12px_28px_-16px_rgb(0_0_0/0.4)]">
        <span aria-hidden="true" className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-ink transition-transform duration-300 ease-settle" style={{ transform: `translateX(${TABS.findIndex((t) => t.id === tab) * 100}%)` }} />
        {TABS.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)}
            className={`relative min-h-11 rounded-full text-[0.9375rem] font-semibold whitespace-nowrap sm:text-base transition-colors duration-200 ${tab === t.id ? "text-paper" : "text-ink"}`}>{t.label}</button>
        ))}
      </div>

      <div id="panel-reply" role="tabpanel" aria-labelledby="tab-reply" hidden={tab !== "reply"} className="mt-6">
        <div className={`${sheet} unfold`}>
          <GrowField className="-mx-3 text-lg sm:text-xl" label="Opening line" value={doc.intro} onChange={(intro) => setDoc({ intro })} />
          <ol className="mt-2">
            {questions.map((q, i) => (
              <li key={q.id} className="flex items-start gap-1 py-1.5">
                <span className="w-6 shrink-0 pt-1.5 text-lg font-bold tabular-nums sm:text-xl" aria-hidden="true">{i + 1}</span>
                <GrowField className="flex-1 text-lg sm:text-xl" label={`Question ${i + 1}`} value={q.text} placeholder="Type a question"
                  onChange={(t) => setDoc({ questions: questions.map((x, j) => (j === i ? { ...x, text: t } : x)) })} />
                <RemoveButton label={`Remove question ${i + 1}`} onClick={() => setDoc({ questions: questions.filter((_, j) => j !== i) })} />
              </li>
            ))}
          </ol>
          <p className="mt-2 text-lg sm:text-xl">Thank you!</p>
          <ListActions add="Add a question" onAdd={() => setDoc({ questions: [...questions, { id: crypto.randomUUID(), field: "extra", text: "" }] })}
            onUndo={doc.questions && (() => setDoc({ questions: undefined }))} />
        </div>
        {/* The two things people need next stay on screen. */}
        <div className="sticky bottom-3 z-10 mx-auto mt-5 flex w-full gap-2 rounded-[2rem] border border-[#c9c9c9] bg-paper p-2 shadow-[0_16px_40px_-14px_rgb(0_0_0/0.5)] sm:w-fit [&>*]:flex-1 sm:[&>*]:flex-none">
          <CopyButton tone="mark" label="Copy this reply" text={reply} />
          <a href={`https://wa.me/?text=${encodeURIComponent(reply())}`} target="_blank" rel="noopener noreferrer" className={`${button.soft} min-h-13 text-center text-base leading-tight font-semibold sm:text-lg`}><Icon name="send" /> Send on WhatsApp</a>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <CopyButton tone="soft" label="Copy questions" text={() => questionsToMarkdown(questions)} />
          <button type="button" className={button.soft} onClick={listen}><Icon name="listen" /> Listen</button>
          <button type="button" className={button.soft} onClick={() => onBack("")}><Icon name="reset" /> New message</button>
        </div>
      </div>

      <div id="panel-review" role="tabpanel" aria-labelledby="tab-review" hidden={tab !== "review"} className={`mt-6 ${sheet}`}>
        <ul className="flex flex-wrap gap-2" aria-label="Key details">
          {details.map((d, i) => {
            const target = doc.points.find((p) => p.field === d.field && p.status === d.status) ?? doc.points.find((p) => p.field === d.field && p.status !== "confirmed") ?? doc.points.find((p) => p.field === d.field);
            const tone = { confirmed: "bg-ink text-paper", unclear: "bg-mark", missing: "border border-dashed border-edge hover:border-ink" }[d.status];
            return (
              <li key={d.field} className="arrive" style={{ "--i": i } as CSSProperties}>
                <button type="button" disabled={!target} onClick={() => target && showPoint(target.id)} className={`press inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-base font-medium ${tone}`}>
                  {d.status !== "missing" && <Icon name={d.status === "confirmed" ? "check" : "question"} className="-ml-1 size-4" />}
                  {d.label}<span className="sr-only">: {STATUS_LABEL[d.status]}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-8 grid items-start gap-x-12 gap-y-10 lg:grid-cols-[1fr_1.45fr]">
          <section aria-labelledby="original-title" className="rounded-2xl bg-mist p-5 sm:p-6 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <h2 id="original-title" className="text-xl font-semibold tracking-[-0.02em]">Their message</h2>
              <button type="button" className={button.text} onClick={() => onBack(doc.request)}>Edit</button>
            </div>
            <div className="mt-3"><RequestText text={doc.request} points={doc.points} vague={doc.vague} active={active} onSelect={showPoint} /></div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 border-t border-hair pt-4 text-base" aria-label="Key to highlights">
              <li><span className="hl hl-confirmed">Confirmed</span></li>
              <li><span className="hl hl-unclear px-1">Unclear</span></li>
              <li><span className="hl hl-vague px-1">Vague word</span></li>
            </ul>
          </section>
          <Findings points={doc.points} vague={doc.vague} whys={doc.whys} open={open} onOpen={setOpen} onHover={setActive} onQuote={showMark}
            onVague={(vague) => setDoc({ vague })}
            onRemove={(id) => { setDoc({ points: doc.points.filter((p) => p.id !== id) }); setOpen(null); }}
            onAdd={() => { const id = `p-${crypto.randomUUID()}`; setDoc({ points: [...doc.points, { id, field: "features", label: "New feature", status: "unclear", detail: "", note: "Added by you.", source: "user" }] }); setOpen(id); afterPaint(() => document.getElementById(id)?.scrollIntoView({ block: "center" })); }}
            onSave={(id, patch, why) => {
              const field = doc.points.find((p) => p.id === id)!.field;
              setDoc({ points: doc.points.map((p) => (p.id === id ? { ...p, ...patch } : p)), ...(why === undefined ? {} : { whys: { ...doc.whys, [field]: why } }) });
              setOpen(null);
              afterPaint(() => document.getElementById(`toggle-${id}`)?.focus({ preventScroll: true }));
            }} />
        </div>
      </div>

      <div id="panel-brief" role="tabpanel" aria-labelledby="tab-brief" hidden={tab !== "brief"} className={`mx-auto mt-6 max-w-4xl ${sheet}`}>
        <PanelHead title="Draft brief" intro="Only confirmed details are filled in. Select any line to edit it.">
          <CopyButton label="Copy brief" text={() => briefToMarkdown(rows, deliverables)} />
          <CopyButton tone="soft" label="Copy all as Markdown" text={() => allToMarkdown(doc, { decisions, questions, rows, deliverables })} />
        </PanelHead>
        <dl className="mt-5 border-t border-hair">
          {rows.map((r) => (
            <div key={r.field} className="grid gap-x-4 border-b border-hair py-3 sm:grid-cols-[11rem_1fr]">
              <dt className="pt-1.5 text-soft">{r.label}</dt>
              <dd className="-ml-3 flex items-start sm:ml-0">
                <GrowField className={`flex-1 text-lg ${r.value.trim() === TBC ? "text-soft" : "font-medium"}`} label={`Brief: ${r.label}`} value={r.value} placeholder={TBC}
                  onChange={(value) => setDoc({ brief: { ...doc.brief, [r.field]: value } })} />
                {r.edited && (
                  <button type="button" className={button.icon} aria-label={`Undo edits to ${r.label}`} title="Undo edits"
                    onClick={() => { const brief = { ...doc.brief }; delete brief[r.field]; setDoc({ brief }); }}><Icon name="reset" /></button>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <h2 className="mt-14 text-2xl font-semibold tracking-[-0.02em]">Deliverables</h2>
        <p className="mt-1 text-soft">What you’ll hand over. Tick items off as you finish them.</p>
        <ul className="mt-4 border-t border-hair">
          {deliverables.map((d, i) => {
            const change = (patch: Partial<Item>) => setDoc({ deliverables: deliverables.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <li key={d.id} className="flex items-start gap-1 border-b border-hair py-2">
                <label className="-ml-2.5 flex size-11 shrink-0 items-center justify-center"><input type="checkbox" className="size-5 accent-ink" checked={!!d.done} onChange={(e) => change({ done: e.target.checked })} aria-label={`Done: ${d.text || "new item"}`} /></label>
                <GrowField className={`flex-1 text-lg ${d.text.includes(TBC) ? "text-soft" : ""}`} label={`Deliverable ${i + 1}`} value={d.text} placeholder="Describe the deliverable" onChange={(t) => change({ text: t })} />
                <RemoveButton label={`Remove deliverable ${d.text || i + 1}`} onClick={() => setDoc({ deliverables: deliverables.filter((_, j) => j !== i) })} />
              </li>
            );
          })}
        </ul>
        <ListActions add="Add a deliverable" onAdd={() => setDoc({ deliverables: [...deliverables, { id: crypto.randomUUID(), text: "", resolved: true }] })}
          onUndo={doc.deliverables && (() => setDoc({ deliverables: undefined }))} />
      </div>
    </div>
  );
}

function PanelHead({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h2>
        <p className="mt-1 text-soft">{intro}</p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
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
