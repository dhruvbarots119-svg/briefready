"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { analyzeRequest } from "@/lib/engine/analyze";
import { findVagueTerms } from "@/lib/engine/vague";
import { allToMarkdown, briefToMarkdown, buildBrief, buildDecisions, buildDeliverables, buildQuestions, fieldStatuses, questionsToMarkdown, REPLY_INTRO, replyText, TBC } from "@/lib/engine/outputs";
import type { Analysis, BriefRow, Deliverable, FieldId, Point, Question } from "@/lib/engine/types";
import { analysisSchema, requestSchema } from "@/lib/schema";
import { Bot } from "./bot";
import { Compose } from "./compose";
import { Findings, VagueWords } from "./findings";
import { calmMotion } from "./plane";
import { PlanePointer } from "./plane-pointer";
import { RequestText } from "./request-text";
import { burst, react } from "./signals";
import { Sky } from "./sky";
import { isMuted, play, setMuted, watchMuted } from "./sound";
import { button, CopyButton, GrowField, Icon, RemoveButton, STATUS_LABEL } from "./ui";
import { Wordmark } from "./wordmark";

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

const TABS: { id: Tab; label: string }[] = [{ id: "reply", label: "Ask" }, { id: "review", label: "Answers" }, { id: "brief", label: "Brief" }];
const RANK = { confirmed: 0, unclear: 1, missing: 2 };
/** The brief reads as a short document, so related details sit together. */
const BRIEF_PARTS: { title: string; fields: FieldId[] }[] = [
  { title: "The project", fields: ["project", "goal", "audience"] },
  { title: "What you’re building", fields: ["pages", "features", "payments", "integrations", "design", "exclusions"] },
  { title: "Who does what", fields: ["content", "hosting", "decider", "done"] },
];
/** WhatsApp marks bold text with single stars. */
const chatText = (markdown: string) => markdown.replace(/^## (.*)$/gm, "*$1*").replace(/\*\*(.+?)\*\*/g, "*$1*");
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
  const [listening, setListening] = useState(false);
  const flagged = useRef(0);

  // The bot raises an eyebrow at each new vague word in the box.
  useEffect(() => {
    const timer = setTimeout(() => {
      const vague = phase === "idle" ? findVagueTerms(text) : [];
      if (vague.length > flagged.current) react({ face: "doubt", ms: 1900, say: `“${vague[vague.length - 1].quote.slice(0, 12)}”?`, sound: "hmm" });
      flagged.current = vague.length;
    }, 350);
    return () => clearTimeout(timer);
  }, [text, phase]);

  async function send(request: string, example: boolean) {
    const parsed = requestSchema.safeParse({ request });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      react({ face: "sad", ms: 2200, sound: "oops" });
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
      play("think");
      await wait(calm ? 250 : 750);
    }
    const result = await pending;
    setDoc({ ...result, key, example, intro: REPLY_INTRO, brief: {}, whys: {} });
    setPhase("done");
    burst({ x: innerWidth / 2, y: 185, count: 70, force: 9 });
    react({ face: "done", ms: 2600, say: "Done!", sound: "tada" });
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
      <MuteButton />
      <header className="px-2 pt-6 sm:px-5"><Wordmark small={phase === "working" || phase === "done"} /></header>

      <main className="flex grow flex-col px-5 sm:px-8">
        <h1 className="sr-only">BriefReady: know what to ask your client</h1>
        <div className={phase === "working" ? "my-auto" : phase === "done" ? "pt-5" : "mt-auto pt-4"}>
          <Bot mood={phase === "working" ? "think" : phase === "folding" ? "watch" : phase === "done" ? "done" : listening ? "listen" : "idle"}
            stage={stage} small={phase === "done"} glance={phase === "idle" && text ? ((text.length % 46) / 46) * 2 - 1 : null} />
        </div>
        {(phase === "idle" || phase === "folding") && (
          <div className="mb-auto pt-2 pb-6 text-center">
            <Compose value={text} onChange={(v) => { setText(v); setError(""); }} onSubmit={send} error={error} onError={setError} folding={phase === "folding"} inputRef={input} onListening={setListening} />
            {doc && phase === "idle" && <button type="button" className={button.text} onClick={() => { setText(doc.request); setPhase("done"); }}><Icon name="reset" /> Go back to my last reply</button>}
          </div>
        )}
        {phase === "working" && (
          <p role="status" className="sr-only">{STAGES[stage]}…</p>
        )}
        {phase === "done" && doc && <Results key={doc.key} doc={doc} setDoc={(patch) => setDoc((d) => d && { ...d, ...patch })} onBack={back} />}
      </main>

      {phase !== "done" && <Steps current={phase === "working" ? 1 : 0} />}
      <footer className="px-5 pb-6 text-center text-sm text-soft">
        <p className="mx-auto w-fit rounded-xl bg-paper px-3 py-1">
          {doc?.engine === "rules+ai" ? "Checked by rules and AI. " : "Checked by rules, not AI. "}Nothing you paste is saved.{" "}
          <a href="https://github.com/dhruvbarots119-svg/briefready" className="font-medium text-ink underline underline-offset-4">Source on GitHub</a>
        </p>
      </footer>
    </div>
  );
}

/** Sound is on by default. The choice is remembered on this device. */
function MuteButton() {
  const muted = useSyncExternalStore(watchMuted, isMuted, () => false);
  return (
    <button type="button" aria-pressed={!muted} aria-label="Sound" title={muted ? "Turn sound on" : "Turn sound off"} onClick={() => setMuted(!muted)}
      className="press absolute top-3 right-3 z-30 inline-flex size-11 items-center justify-center rounded-full bg-mist text-ink hover:bg-hair max-sm:top-25 max-sm:right-2 max-sm:size-10">
      <Icon name={muted ? "muted" : "listen"} className="size-5" />
    </button>
  );
}

function Steps({ current }: { current: number }) {
  const steps = [["paste", "Paste your client’s message"], ["find", "We find what’s missing"], ["send", "Send the questions back"]] as const;
  return (
    <ol aria-label="How it works" className="mx-auto mb-4 flex flex-col items-center gap-x-4 gap-y-1 px-5 sm:flex-row sm:flex-wrap sm:justify-center">
      {steps.map(([icon, label], i) => (
        <li key={label} aria-current={i === current ? "step" : undefined}
          className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[0.9375rem] transition-colors duration-300 ${i === current ? "bg-ink text-paper" : "bg-paper text-soft"}`}>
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
  const changeTab = (next: Tab) => {
    setTab(next);
    // Each step starts at its top, not wherever the last one was scrolled to.
    window.scrollTo({ top: 0, behavior: "instant" });
    react({ reply: { face: "happy", ms: 1400 }, review: { face: "listen", ms: 1800, say: "Tell me!", sound: "happy" }, brief: { face: "cool", ms: 1800, say: "Nice.", sound: "happy" } }[next] as Parameters<typeof react>[0]);
  };

  function showPoint(id: string) {
    setTab("review");
    setActive(id);
    afterPaint(() => {
      const row = document.getElementById(id);
      row?.scrollIntoView({ block: "center" });
      (document.getElementById(`quick-${id}`) ?? document.getElementById(`toggle-${id}`) ?? row?.querySelector<HTMLElement>("a"))?.focus({ preventScroll: true });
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
    changeTab(next);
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

  const goTo = (next: Tab) => {
    changeTab(next);
    afterPaint(() => document.getElementById("result-title")?.focus({ preventScroll: true }));
  };
  const waiting = rows.filter((r) => r.value.trim() === TBC && r.field !== "deadline" && r.field !== "budget");
  const heads: Record<Tab, { title: string; text: ReactNode }> = {
    reply: {
      title: left ? "Your reply is ready" : "Nothing is missing",
      text: left ? <>{doc.example && "This is an example. "}This client left out <b className="rounded-md bg-mark px-1.5 py-0.5 font-medium whitespace-nowrap">{left} of {details.length}</b> things you need to know. Send them this.</> : "Every key detail is settled. You can give a price.",
    },
    review: { title: "What did they say?", text: "When your client replies, type their answers here." },
    brief: { title: "Your project brief", text: left ? "What you’ve both agreed so far. It fills in as you add answers." : "Everything is agreed. Share it, then start work." },
  };
  const openField = (field: FieldId) => {
    const p = doc.points.find((x) => x.field === field && x.status !== "confirmed");
    if (p) showPoint(p.id);
    else changeTab("review");
  };
  function answer(id: string, patch: Partial<Point>) {
    const points = doc.points.map((p) => (p.id === id ? { ...p, ...patch } : p));
    setDoc({ points });
    if (patch.status !== "confirmed") return;
    const box = document.getElementById(`quick-${id}`)?.getBoundingClientRect();
    if (box) burst({ x: box.right - 20, y: box.top + box.height / 2, count: 16, force: 3.4 });
    react(fieldStatuses(points).every((d) => d.status === "confirmed") ? { face: "done", ms: 2600, say: "All set!", sound: "tada" } : { face: "happy", ms: 1400, say: "Got it!", sound: "happy" });
  }

  const sheet = "rounded-[1.25rem] border border-[#d6d6d6] bg-paper p-5 shadow-[0_14px_36px_-24px_rgb(0_0_0/0.3)] sm:p-7";
  const dock = "sticky bottom-3 z-10 mx-auto mt-5 flex w-full gap-2 rounded-full border border-[#d6d6d6] bg-paper p-1.5 shadow-[0_10px_28px_-14px_rgb(0_0_0/0.4)] sm:w-fit [&>*]:flex-1 sm:[&>*]:flex-none";
  return (
    <div className={`mx-auto w-full pt-3 pb-14 ${tab === "review" ? "max-w-[70rem]" : tab === "brief" ? "max-w-[46rem]" : "max-w-[40rem]"}`}>
      <div className="text-center">
        <h2 id="result-title" tabIndex={-1} className="text-[2rem] leading-[1.08] font-normal tracking-[-0.035em] outline-none sm:text-[2.625rem]">{heads[tab].title}</h2>
        <p className="mx-auto mt-2 max-w-[52ch] text-base sm:text-[1.0625rem]">{heads[tab].text}</p>
      </div>

      <div role="tablist" aria-label="Steps" onKeyDown={onTabKey} className="sticky top-3 z-20 mx-auto mt-6 grid max-w-md grid-cols-3 rounded-full border border-[#c9c9c9] bg-paper p-1 shadow-[0_8px_20px_-14px_rgb(0_0_0/0.3)]">
        <span aria-hidden="true" className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-ink transition-transform duration-300 ease-settle" style={{ transform: `translateX(${TABS.findIndex((t) => t.id === tab) * 100}%)` }} />
        {TABS.map((t, i) => (
          <button key={t.id} id={`tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => changeTab(t.id)}
            className={`relative inline-flex min-h-11 items-center justify-center gap-2 rounded-full text-base font-medium transition-colors duration-200 ${tab === t.id ? "text-paper" : "text-ink"}`}>
            <span className={`inline-flex size-5.5 items-center justify-center rounded-full text-sm tabular-nums ${tab === t.id ? "bg-mark text-ink" : "bg-mist"}`}>{i + 1}</span>{t.label}
          </button>
        ))}
      </div>

      <div id="panel-reply" role="tabpanel" aria-labelledby="tab-reply" hidden={tab !== "reply"} className="mt-6">
        <div className={`${sheet} unfold`}>
          <GrowField className="-mx-3" label="Opening line" value={doc.intro} onChange={(intro) => setDoc({ intro })} />
          <ol className="mt-2">
            {questions.map((q, i) => (
              <li key={q.id} className="flex items-start gap-1 py-0.5">
                <span className="w-6 shrink-0 pt-1.5 font-medium tabular-nums" aria-hidden="true">{i + 1}</span>
                <GrowField className="flex-1" label={`Question ${i + 1}`} value={q.text} placeholder="Type a question"
                  onChange={(t) => setDoc({ questions: questions.map((x, j) => (j === i ? { ...x, text: t } : x)) })} />
                <RemoveButton label={`Remove question ${i + 1}`} onClick={() => setDoc({ questions: questions.filter((_, j) => j !== i) })} />
              </li>
            ))}
          </ol>
          <p className="mt-2">Thank you!</p>
          <ListActions add="Add a question" onAdd={() => setDoc({ questions: [...questions, { id: crypto.randomUUID(), field: "extra", text: "" }] })}
            onUndo={doc.questions && (() => setDoc({ questions: undefined }))} />
        </div>
        {/* The two things people need next stay on screen. */}
        <div className={dock}>
          <CopyButton tone="mark" label="Copy this reply" text={reply} />
          <a href={`https://wa.me/?text=${encodeURIComponent(reply())}`} target="_blank" rel="noopener noreferrer" className={`${button.soft} whitespace-nowrap max-sm:px-3.5`} aria-label="Send on WhatsApp"><Icon name="send" /> <span className="max-sm:hidden">Send on</span> WhatsApp</a>
        </div>
        <p className="mt-5 text-center"><button type="button" className={button.text} onClick={() => goTo("review")}>They replied? Add their answers <Icon name="arrow" /></button></p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <CopyButton tone="soft" label="Copy questions" text={() => questionsToMarkdown(questions)} />
          <button type="button" className={button.soft} onClick={listen}><Icon name="listen" /> Listen</button>
          <button type="button" className={button.soft} onClick={() => onBack("")}><Icon name="reset" /> New message</button>
        </div>
      </div>

      <div id="panel-review" role="tabpanel" aria-labelledby="tab-review" hidden={tab !== "review"} className="mt-6">
        <div className="grid items-start gap-5 lg:grid-cols-[21rem_1fr]">
          <section aria-labelledby="original-title" className={`${sheet} !rounded-tl-md lg:sticky lg:top-22 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto`}>
            <div className="flex items-center justify-between gap-3">
              <h3 id="original-title" className="text-xl font-medium tracking-[-0.02em]">Their message</h3>
              <button type="button" className={button.text} onClick={() => onBack(doc.request)}>Edit</button>
            </div>
            <div className="mt-2"><RequestText text={doc.request} points={doc.points} vague={doc.vague} active={active} onSelect={showPoint} /></div>
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[0.9375rem]" aria-label="Key to highlights">
              <li><span className="hl hl-confirmed">Confirmed</span></li>
              <li><span className="hl hl-unclear px-1">Unclear</span></li>
              <li><span className="hl hl-vague px-1">Vague</span></li>
            </ul>
            <VagueWords vague={doc.vague} onHover={setActive} onQuote={showMark} onVague={(vague) => setDoc({ vague })} />
          </section>
          <div className={sheet}>
            <div className="mb-7">
              <p className="font-medium">{details.length - left} of {details.length} details confirmed</p>
              <div aria-hidden="true" className="mt-2 flex gap-1">
                {[...details].sort((a, b) => RANK[a.status] - RANK[b.status]).map((d) => (
                  <span key={d.field} title={`${d.label}: ${STATUS_LABEL[d.status]}`} className={`h-2 flex-1 rounded-full transition-colors duration-300 ${{ confirmed: "bg-ink", unclear: "bg-mark", missing: "bg-hair" }[d.status]}`} />
                ))}
              </div>
            </div>
            <Findings points={doc.points} whys={doc.whys} open={open} onOpen={setOpen} onHover={setActive} onQuote={showMark} onAnswer={answer}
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
        <p className="mt-6 text-center"><button type="button" className={button.solid} onClick={() => goTo("brief")}>See the brief <Icon name="arrow" /></button></p>
      </div>

      <div id="panel-brief" role="tabpanel" aria-labelledby="tab-brief" hidden={tab !== "brief"} className="mt-6">
        <article className={`${sheet} sm:!p-10`}>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["deadline", "budget"] as const).map((f) => {
              const r = rows.find((x) => x.field === f)!, empty = r.value.trim() === TBC;
              return (
                <div key={f} className={`rounded-2xl p-4 ${empty ? "border border-dashed border-edge" : "bg-mark"}`}>
                  <p className="text-[0.9375rem]">{r.label}</p>
                  {empty ? (
                    <div className="mt-1 flex items-center justify-between gap-2"><span className="text-lg text-soft">{TBC}</span><button type="button" className={`${button.soft} !min-h-9 !px-4`} onClick={() => openField(f)} aria-label={`Add ${r.label.toLowerCase()}`}>Add</button></div>
                  ) : <BriefValue row={r} className="-ml-3 text-xl font-medium tracking-[-0.02em]" doc={doc} setDoc={setDoc} />}
                </div>
              );
            })}
          </div>

          {BRIEF_PARTS.map((part) => {
            const mine = rows.filter((r) => part.fields.includes(r.field) && r.value.trim() !== TBC);
            if (!mine.length) return null;
            return (
              <section key={part.title} className="mt-9">
                <h3 className="text-xl font-medium tracking-[-0.02em]">{part.title}</h3>
                <dl className="mt-3 border-t border-hair">
                  {mine.map((r) => (
                    <div key={r.field} className="grid gap-x-4 border-b border-hair py-2 sm:grid-cols-[10rem_1fr]">
                      <dt className="pt-1.5 text-soft">{r.label}</dt>
                      <dd><BriefValue row={r} className="font-medium max-sm:-ml-3" doc={doc} setDoc={setDoc} /></dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })}

          <section className="mt-9">
            <h3 className="text-xl font-medium tracking-[-0.02em]">What you’ll deliver</h3>
            <p className="mt-1 text-soft">Tick things off as you finish them.</p>
            <ul className="mt-3 border-t border-hair">
              {deliverables.map((d, i) => {
                const change = (patch: Partial<Item>) => setDoc({ deliverables: deliverables.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                return (
                  <li key={d.id} className="flex items-start gap-1 border-b border-hair py-1.5">
                    <label className="-ml-2.5 flex size-11 shrink-0 items-center justify-center"><input type="checkbox" className="size-5 accent-ink" checked={!!d.done} onChange={(e) => change({ done: e.target.checked })} aria-label={`Done: ${d.text || "new item"}`} /></label>
                    <GrowField className={`flex-1 pt-0.5 ${d.done ? "line-through" : ""} ${d.done || d.text.includes(TBC) ? "text-soft" : ""}`} label={`Deliverable ${i + 1}`} value={d.text} placeholder="Describe the deliverable" onChange={(t) => change({ text: t })} />
                    <RemoveButton label={`Remove deliverable ${d.text || i + 1}`} onClick={() => setDoc({ deliverables: deliverables.filter((_, j) => j !== i) })} />
                  </li>
                );
              })}
            </ul>
            <ListActions add="Add a deliverable" onAdd={() => setDoc({ deliverables: [...deliverables, { id: crypto.randomUUID(), text: "", resolved: true }] })}
              onUndo={doc.deliverables && (() => setDoc({ deliverables: undefined }))} />
          </section>

          {waiting.length > 0 && (
            <section className="mt-9 rounded-2xl bg-mist p-5">
              <h3 className="text-xl font-medium tracking-[-0.02em]">To be confirmed</h3>
              <p className="mt-1 text-soft">Select one to add the answer.</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {waiting.map((r) => (
                  <li key={r.field}><button type="button" onClick={() => openField(r.field)} className="press inline-flex min-h-10 items-center gap-1.5 rounded-full border border-dashed border-edge bg-paper px-4 font-medium hover:border-ink"><Icon name="plus" className="-ml-1 size-4" />{r.label}</button></li>
                ))}
              </ul>
            </section>
          )}
        </article>
        <div className={dock}>
          <CopyButton tone="mark" label="Copy brief" text={() => briefToMarkdown(rows, deliverables)} />
          <a href={`https://wa.me/?text=${encodeURIComponent(chatText(briefToMarkdown(rows, deliverables)))}`} target="_blank" rel="noopener noreferrer" className={`${button.soft} whitespace-nowrap max-sm:px-3.5`} aria-label="Send the brief on WhatsApp"><Icon name="send" /> <span className="max-sm:hidden">Send on</span> WhatsApp</a>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <CopyButton tone="soft" label="Copy all as Markdown" text={() => allToMarkdown(doc, { decisions, questions, rows, deliverables })} />
          <button type="button" className={button.soft} onClick={() => onBack("")}><Icon name="reset" /> New message</button>
        </div>
      </div>
    </div>
  );
}

/** One editable answer in the brief, with a way back to the original. */
function BriefValue({ row: r, className, doc, setDoc }: { row: BriefRow & { edited: boolean }; className: string; doc: Doc; setDoc: (patch: Partial<Doc>) => void }) {
  return (
    <div className="flex items-start">
      <GrowField className={`flex-1 ${className}`} label={`Brief: ${r.label}`} value={r.value} placeholder={TBC} onChange={(value) => setDoc({ brief: { ...doc.brief, [r.field]: value } })} />
      {r.edited && (
        <button type="button" className={button.icon} aria-label={`Undo edits to ${r.label}`} title="Undo edits"
          onClick={() => { const brief = { ...doc.brief }; delete brief[r.field]; setDoc({ brief }); }}><Icon name="reset" /></button>
      )}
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
