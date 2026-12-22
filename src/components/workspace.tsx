"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { analyzeRequest } from "@/lib/engine/analyze";
import { fieldStatuses, REPLY_INTRO } from "@/lib/engine/outputs";
import type { Analysis, FieldId } from "@/lib/engine/types";
import { findVagueTerms } from "@/lib/engine/vague";
import { allProjects, nameFor, noProjects, patchProject, removeProject, saveProject, watchProjects } from "@/lib/projects";
import { analysisSchema, requestSchema, type Project } from "@/lib/schema";
import { Bot } from "./bot";
import { Brief, outputs } from "./brief";
import { Checklist, Said } from "./checklist";
import { Compose } from "./compose";
import { Conversation } from "./conversation";
import { calmMotion } from "./plane";
import { PlanePointer } from "./plane-pointer";
import { burst, react } from "./signals";
import { Sky } from "./sky";
import { isMuted, setMuted, watchMuted } from "./sound";
import { button, Icon } from "./ui";
import { echo } from "./voice-lines";
import { Wordmark } from "./wordmark";

type Phase = "idle" | "folding" | "working";

const STAGES = ["Reading the message", "Looking for a date", "Looking for a budget", "Spotting vague words", "Writing your questions"];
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

/** The open project lives in the address, so refresh and the browser's Back button both work. */
const watchHash = (fn: () => void) => { addEventListener("hashchange", fn); return () => removeEventListener("hashchange", fn); };
const openId = () => location.hash.slice(1);
function leaveProject() {
  window.speechSynthesis?.cancel();
  location.hash = "";
  window.scrollTo({ top: 0, behavior: "instant" });
}

export function Workspace() {
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState(0);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const flagged = useRef(false);
  const projects = useSyncExternalStore(watchProjects, allProjects, noProjects);
  const id = useSyncExternalStore(watchHash, openId, () => "");
  const doc = phase === "idle" ? projects.find((p) => p.id === id) : undefined;

  // The bot raises an eyebrow at the first vague word in the box, then lets you get on with it.
  useEffect(() => {
    const timer = setTimeout(() => {
      const vague = phase === "idle" && !id ? findVagueTerms(text) : [];
      if (vague.length && !flagged.current) react({ face: "doubt", ms: 1900, say: echo(vague[0].quote) });
      flagged.current = vague.length > 0;
    }, 500);
    return () => clearTimeout(timer);
  }, [text, phase, id]);

  async function send(request: string, example: boolean) {
    const parsed = requestSchema.safeParse({ request });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      react({ face: "sad", ms: 2200, say: "Uh oh" });
      input.current?.focus();
      return;
    }
    const calm = calmMotion();
    setError("");
    setText(request);
    const pending = fetchReview(request);
    setPhase("folding");
    await wait(calm ? 0 : 500);
    setPhase("working");
    window.scrollTo({ top: 0 });
    for (let i = 0; i < STAGES.length; i++) {
      setStage(i);
      await wait(calm ? 300 : 400);
    }
    const result = await pending;
    // Examples share one slot, so trying a few doesn't fill up the list.
    const project: Project = { ...result, id: example ? "example" : crypto.randomUUID(), title: nameFor(request), updated: Date.now(), example, intro: REPLY_INTRO, waiting: false, rounds: [], whys: {} };
    saveProject(project);
    location.hash = project.id;
    setText("");
    setPhase("idle");
    burst({ x: innerWidth / 2, y: 185, count: 60, force: 8 });
    react({ face: "done", ms: 2600, say: "All done!", sound: "chime" });
    afterPaint(() => document.getElementById("guide")?.focus({ preventScroll: true }));
  }

  const home = !doc && phase !== "working";
  return (
    <div className="flex min-h-svh flex-col">
      <Sky mood={phase === "working" ? "working" : doc ? "done" : "idle"} />
      <PlanePointer />
      <MuteButton below={!doc} />
      <header className="px-2 pt-6 sm:px-5"><Wordmark size={doc ? "small" : phase === "working" ? "medium" : "large"} /></header>

      <main className="flex grow flex-col px-4 sm:px-8">
        <h1 className="sr-only">BriefReady: know what to ask your client</h1>
        <div className={phase === "working" ? "my-auto" : doc ? "mx-auto flex w-full max-w-[74rem] items-center gap-4 pt-6 sm:gap-6" : "mt-auto pt-4"}>
          <Bot mood={phase === "working" ? "think" : phase === "folding" ? "watch" : doc ? "done" : listening ? "listen" : "idle"}
            stage={stage} small={!!doc} glance={!doc && phase === "idle" && text ? ((text.length % 46) / 46) * 2 - 1 : null} />
          {doc && <Guide doc={doc} />}
        </div>
        {home && (
          <div className="mb-auto pt-2 pb-6 text-center">
            <Compose value={text} onChange={(v) => { setText(v); setError(""); }} onSubmit={send} error={error} onError={setError} folding={phase === "folding"} inputRef={input} onListening={setListening} />
            <Projects projects={projects} />
          </div>
        )}
        {phase === "working" && (
          <div role="status" className="mx-auto -mt-6 mb-auto pb-8 text-center">
            <p key={stage} className="reveal text-[1.25rem] font-medium tracking-[-0.02em]">{STAGES[stage]}…</p>
            <ol aria-hidden="true" className="mt-3 flex justify-center gap-1.5">{STAGES.map((s, i) => <li key={s} className={`h-1.5 w-8 rounded-full transition-colors duration-500 ${i <= stage ? "bg-ink" : "bg-hair"}`} />)}</ol>
          </div>
        )}
        {doc && <Desk key={doc.id} doc={doc} onReuse={() => { setText(doc.request); leaveProject(); afterPaint(() => input.current?.focus()); }} />}
      </main>

      {!doc && <Steps current={phase === "working" ? 1 : 0} />}
      <footer className="px-5 pt-4 pb-6 text-center text-sm text-soft">
        <p className="mx-auto w-fit rounded-xl bg-paper px-3 py-1">
          {!doc ? "Your message is checked by rules and sent to Google Gemini, so leave out private details. " : doc.engine === "rules+ai" ? "Checked by rules and AI. " : "Checked by rules, not AI. "}{doc && "This is a draft to review, not a contract. "}Projects are saved only in this browser.{" "}
          <a href="https://github.com/dhruvbarots119-svg/briefready" className="font-medium text-ink underline underline-offset-4">Source on GitHub</a>
        </p>
      </footer>
    </div>
  );
}

/** The bot always says what to do next, so nobody has to work it out from the screen. */
function Guide({ doc }: { doc: Project }) {
  const { questions } = outputs(doc);
  const details = fieldStatuses(doc.points), left = details.filter((d) => d.status !== "confirmed").length;
  const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"}`;
  const [title, text] =
    !doc.rounds.length && !doc.points.some((p) => p.status !== "missing") ? ["I couldn’t find any details", "Ask them what they need, by when and for how much. Your reply below does exactly that."]
    : doc.rounds.length && !questions.length ? ["Your brief is ready", "Send it to your client to confirm, then start work."]
    : doc.waiting ? ["Now wait for their reply", "You can close this page. When they answer, come back and paste the reply below."]
    : doc.rounds.length ? [left ? `${things(left)} left to settle` : "Nearly there", "I’ve written a follow-up that asks only what’s still open."]
    : left ? [`Your client left out ${things(left)}`, questions.length < left ? `Send these ${questions.length} questions first. I’ll ask about the rest after they reply.` : "Below: what they meant, what’s missing, and a reply that asks for it."]
    : ["Your client covered everything", "You have what you need to give a price. These extra questions are optional."];
  return (
    <div className="relative min-w-0 rounded-2xl rounded-bl-md bg-paper/85 py-1">
      <h2 id="guide" tabIndex={-1} className="text-[1.5rem] leading-[1.12] font-medium tracking-[-0.03em] outline-none sm:text-[2.125rem]">{title}</h2>
      <p aria-live="polite" className="mt-1 text-[0.9375rem] sm:text-[1.0625rem]">{text}</p>
    </div>
  );
}

/** One project: what the client said, what's still open, the brief, and your reply beside them. */
function Desk({ doc, onReuse }: { doc: Project; onReuse: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const patch = (p: Partial<Project>) => patchProject(doc.id, p);

  /** Bring a detail into view and open it for editing. */
  function edit(id: string) {
    setActive(id);
    // Vague words are explained under the message. Everything else is a line in a card.
    if (!doc.points.some((p) => p.id === id)) {
      const term = document.getElementById(id);
      term?.closest("details")?.setAttribute("open", "");
      afterPaint(() => term?.scrollIntoView({ block: "center" }));
      return;
    }
    setOpen(id);
    afterPaint(() => document.getElementById(id)?.scrollIntoView({ block: "center" }));
  }
  function showMark(id: string) {
    setActive(id);
    afterPaint(() => document.getElementById(`mark-${id}`)?.scrollIntoView({ block: "center" }));
  }
  const editField = (field: FieldId) => {
    const point = doc.points.find((p) => p.field === field && p.status !== "confirmed") ?? doc.points.find((p) => p.field === field);
    if (point) edit(point.id);
  };

  return (
    <div id="desk" className="mx-auto mt-5 w-full max-w-[76rem] scroll-mt-3 pb-8">
      <div className="no-print flex items-center gap-1 rounded-full border border-[#d6d6d6] bg-paper p-1 shadow-[0_8px_20px_-16px_rgb(0_0_0/0.4)]">
        <button type="button" onClick={leaveProject} className={`${button.soft} !min-h-10 !px-4`}><Icon name="back" /> Projects</button>
        <input aria-label="Project name" value={doc.title} maxLength={80} onChange={(e) => patch({ title: e.target.value })} onBlur={() => { if (!doc.title.trim()) patch({ title: nameFor(doc.request) }); }}
          className="min-h-10 min-w-0 flex-1 truncate rounded-full bg-transparent px-3 font-medium hover:bg-mist" />
        {doc.example && <span className="shrink-0 rounded-full bg-mark px-2.5 py-0.5 text-sm font-medium">Example</span>}
        <span className="hidden items-center gap-1.5 px-3 text-[0.9375rem] text-soft md:inline-flex"><Icon name="check" /> Saved on this device</span>
        <button type="button" onClick={onReuse} className={`${button.text} !min-h-10 shrink-0 px-3 max-sm:hidden`}>Edit message</button>
      </div>

      {/* Phones read top to bottom: the message, then the reply to send, then the detail. */}
      <div className="mt-6 grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_25rem] xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1"><Said doc={doc} patch={patch} active={active} onActive={setActive} onPoint={edit} /></div>
        <aside className="no-print min-w-0 rounded-[1.25rem] lg:sticky lg:top-4 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:max-h-[calc(100svh-2rem)] lg:overflow-y-auto lg:overscroll-contain lg:p-1">
          <Conversation doc={doc} patch={patch} active={active} onPoint={edit} onBrief={() => document.getElementById("brief")?.scrollIntoView({ block: "start", behavior: "smooth" })} />
        </aside>
        <div className="min-w-0 lg:col-start-1 lg:row-start-2"><Checklist doc={doc} patch={patch} active={active} onActive={setActive} open={open} onOpen={setOpen} onQuote={showMark} /></div>
        <div className="min-w-0 scroll-mt-4 lg:col-start-1 lg:row-start-3 print:!block"><Brief doc={doc} patch={patch} onEdit={editField} /></div>
      </div>
    </div>
  );
}

const when = (time: number) => {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000);
  return days < 1 ? "Today" : days === 1 ? "Yesterday" : new Date(time).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

/** Replies can take days, so earlier projects wait here. Hidden until there is one. */
function Projects({ projects }: { projects: Project[] }) {
  const [removed, setRemoved] = useState<Project | null>(null);
  if (!projects.length && !removed) return null;
  return (
    <section aria-labelledby="projects-title" className="mx-auto mt-6 max-w-[31rem] rounded-[1.25rem] border border-[#d6d6d6] bg-paper p-2 text-left">
      <h2 id="projects-title" className="px-3 pt-2 pb-1 font-medium">Your projects</h2>
      <ul>
        {projects.map((p) => {
          const details = fieldStatuses(p.points), settled = details.filter((d) => d.status === "confirmed").length;
          return (
            <li key={p.id} className="flex items-center rounded-xl hover:bg-mist">
              <a href={`#${p.id}`} onClick={() => window.scrollTo({ top: 0, behavior: "instant" })} className="min-w-0 flex-1 px-3 py-2.5">
                <span className="block truncate font-medium">{p.title}</span>
                <span className="block text-[0.9375rem] text-soft">{p.example ? "Example" : settled === details.length ? "Brief ready" : p.waiting ? "Waiting for a reply" : p.rounds.length ? "Follow-up to send" : "Questions to send"}, {settled} of {details.length} confirmed, {when(p.updated).toLowerCase()}</span>
              </a>
              <button type="button" className={button.icon} aria-label={`Delete ${p.title}`} title="Delete" onClick={() => { setRemoved(p); removeProject(p.id); }}><Icon name="trash" /></button>
            </li>
          );
        })}
      </ul>
      {removed && <p role="status" className="flex items-center justify-between gap-3 px-3 text-soft"><span className="truncate">Deleted “{removed.title}”</span><button type="button" className={button.text} onClick={() => { saveProject(removed); setRemoved(null); }}>Undo</button></p>}
    </section>
  );
}

/** Sound is on by default. The choice is remembered on this device. */
function MuteButton({ below }: { below: boolean }) {
  const muted = useSyncExternalStore(watchMuted, isMuted, () => false);
  return (
    <button type="button" aria-pressed={!muted} aria-label="Sound" title={muted ? "Turn sound on" : "Turn sound off"} onClick={() => setMuted(!muted)}
      className={`press absolute top-3 right-3 z-30 inline-flex size-11 items-center justify-center rounded-full bg-mist text-ink hover:bg-hair max-sm:right-2 max-sm:size-10 ${below ? "max-sm:top-25" : ""}`}>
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
