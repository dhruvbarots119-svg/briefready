"use client";

import { useState, type ReactNode } from "react";
import { fieldStatuses, FOLLOW_UP_INTRO, questionsToMarkdown, replyText } from "@/lib/engine/outputs";
import { readReply } from "@/lib/engine/reply";
import { saveProject } from "@/lib/projects";
import { sampleReply } from "@/lib/samples";
import { MAX_REQUEST, type Project } from "@/lib/schema";
import { ListActions, outputs, whatsapp } from "./brief";
import { RequestText } from "./request-text";
import { burst, react } from "./signals";
import { button, CopyButton, GrowField, Icon, RemoveButton } from "./ui";

interface Props { doc: Project; patch: (p: Partial<Project>) => void; active: string | null; onActive: (id: string | null) => void; onPoint: (id: string) => void; onBrief: () => void }
const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0] ?? "").toLowerCase().replace(/^./, (c) => c.toUpperCase());

/** The chat with the client, in order: what they said, what you asked, what they answered. */
export function Conversation({ doc, patch, active, onActive, onPoint, onBrief }: Props) {
  const { questions, chatBrief, brief } = outputs(doc);
  const [undo, setUndo] = useState<Project | null>(null);
  const finished = doc.rounds.length > 0 && !questions.length;
  const message = () => replyText(questions, doc.intro);
  // Remember the questions as they were sent, so "1." in the reply means the right one.
  const sent = () => patch({ asked: questions, waiting: true });

  function listen() {
    if (!window.speechSynthesis) return;
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
    const u = new SpeechSynthesisUtterance(message());
    Object.assign(u, { lang: "en-IN", rate: 0.95 });
    speechSynthesis.speak(u);
  }

  function receive(reply: string) {
    const asked = doc.asked ?? questions, r = readReply(reply, asked, doc.points, doc.rounds.length + 1);
    setUndo(doc);
    patch({ points: r.points, questions: undefined, asked: undefined, waiting: false, intro: FOLLOW_UP_INTRO,
      rounds: [...doc.rounds, { asked, reply, settled: r.settled, unclear: r.unclear, loose: r.loose }] });
    const all = fieldStatuses(r.points).every((d) => d.status === "confirmed");
    if (r.settled.length) burst({ x: innerWidth / 2, y: innerHeight / 2, count: 50, force: 7 });
    react(all ? { face: "done", ms: 2600, say: "All done!", sound: "done" } : r.settled.length ? { face: "happy", ms: 2000, say: "Got it!", sound: "gotit" } : { face: "doubt", ms: 2200, say: "Hmm?", sound: "hmm" });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const note = document.getElementById("sorted");
      note?.focus({ preventScroll: true });
      note?.scrollIntoView({ block: "center" });
    }));
  }

  const lastWith = (quote: string) => doc.rounds.findLastIndex((r) => r.reply.includes(quote));
  return (
    <section aria-label="Conversation" className="space-y-5 text-left">
      <Message who="Client">
        <RequestText text={doc.request} points={doc.points.filter((p) => p.source !== "reply")} vague={doc.vague} active={active} onSelect={onPoint} />
        {doc.vague.length > 0 && (
          <details className="group mt-3 border-t border-[#d9d9d9] pt-1" open>
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-medium [&::-webkit-details-marker]:hidden">
              {doc.vague.length === 1 ? "1 vague word" : `${doc.vague.length} vague words`} <Icon name="chevron" className="size-4 transition-transform group-open:rotate-180" />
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
      </Message>

      {doc.rounds.map((r, i) => {
        const latest = i === doc.rounds.length - 1;
        const cited = doc.points.filter((p) => p.source === "reply" && p.quote && lastWith(p.quote) === i).map((p) => ({ ...p, start: r.reply.indexOf(p.quote!) }));
        return (
          <div key={i} className="space-y-5">
            <Message who="You">
              <details>
                <summary className="min-h-7 cursor-pointer font-medium">You asked {r.asked.length} {r.asked.length === 1 ? "question" : "questions"}</summary>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5">{r.asked.map((q) => <li key={q.id}>{q.text}</li>)}</ol>
              </details>
            </Message>
            <Message who="Client"><RequestText text={r.reply} points={cited} vague={[]} active={active} onSelect={onPoint} /></Message>
            <div id={latest ? "sorted" : undefined} tabIndex={latest ? -1 : undefined} role={latest ? "status" : undefined} className="rounded-2xl border border-mark bg-mark-soft px-4 py-3 outline-none">
              {r.settled.length > 0 && <p className="flex gap-2.5"><Icon name="check" className="mt-1 size-4" /><span><b className="font-medium">Added to the brief:</b> {list(r.settled)}.</span></p>}
              {r.unclear.length > 0 && <p className="mt-1 flex gap-2.5"><Icon name="question" className="mt-1 size-4" /><span><b className="font-medium">Not settled yet:</b> {list(r.unclear)}.</span></p>}
              {r.loose.length > 0 && <p className="mt-1 flex gap-2.5"><Icon name="find" className="mt-1 size-4" /><span><b className="font-medium">Couldn’t place:</b> {r.loose.map((l) => `“${l}”`).join(", ")}.</span></p>}
              {!r.settled.length && !r.unclear.length && !r.loose.length && <p>I couldn’t find any answers in that. You can select a line in the brief and type the answer yourself.</p>}
              <p className="mt-1 flex flex-wrap gap-x-5">
                <button type="button" className={`${button.text} lg:hidden`} onClick={onBrief}>See the brief</button>
                {latest && undo && <button type="button" className={button.text} onClick={() => { saveProject(undo); setUndo(null); }}><Icon name="reset" /> Undo</button>}
              </p>
            </div>
          </div>
        );
      })}

      {finished ? (
        <Message who="You" draft>
          <p className="text-lg font-medium tracking-[-0.01em]">Everything is decided.</p>
          <p className="mt-1">Send your client the brief and ask them to say yes before you start.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <CopyButton tone="mark" label="Copy the brief" text={() => `Here is what we agreed. Please reply “yes” if it’s all correct.\n\n${brief()}`} />
            <a href={whatsapp(`Here is what we agreed. Please reply “yes” if it’s all correct.\n\n${chatBrief()}`)} target="_blank" rel="noopener noreferrer" className={button.soft}><Icon name="send" /> WhatsApp</a>
          </div>
        </Message>
      ) : (
        <Message who="You" draft note={doc.waiting ? "Sent" : "Ready to send"}>
          <GrowField className="-mx-3" label="Opening line" value={doc.intro} onChange={(intro) => patch({ intro })} />
          <ol className="mt-1">
            {questions.map((q, i) => (
              <li key={q.id} className="flex items-start">
                <span className="w-5 shrink-0 pt-1.5 font-medium tabular-nums" aria-hidden="true">{i + 1}</span>
                <GrowField className="flex-1" label={`Question ${i + 1}`} value={q.text} placeholder="Type a question" onChange={(t) => patch({ questions: questions.map((x, j) => (j === i ? { ...x, text: t } : x)) })} />
                <RemoveButton label={`Remove question ${i + 1}`} onClick={() => patch({ questions: questions.filter((_, j) => j !== i) })} />
              </li>
            ))}
          </ol>
          <p className="mt-1">Thank you!</p>
          <ListActions add="Add a question" onAdd={() => patch({ questions: [...questions, { id: crypto.randomUUID(), field: "extra", text: "" }] })} onUndo={doc.questions && (() => patch({ questions: undefined }))} />
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton tone={doc.waiting ? "soft" : "mark"} label="Copy message" text={message} onCopied={sent} />
            <a href={whatsapp(message())} onClick={sent} target="_blank" rel="noopener noreferrer" className={button.soft} aria-label="Send on WhatsApp"><Icon name="send" /> WhatsApp</a>
            <CopyButton tone="soft" label="Copy questions" text={() => questionsToMarkdown(questions)} onCopied={sent} />
            <button type="button" className={button.soft} onClick={listen}><Icon name="listen" /> Listen</button>
          </div>
        </Message>
      )}

      {!finished && <ReplyBox key={doc.rounds.length} ready={doc.waiting} onSend={receive} sample={doc.example ? () => sampleReply(doc.asked ?? questions) : undefined} />}
    </section>
  );
}

function Message({ who, draft, note, children }: { who: "Client" | "You"; draft?: boolean; note?: string; children: ReactNode }) {
  const mine = who === "You";
  return (
    <div className={mine ? "pl-5 sm:pl-10" : "pr-5 sm:pr-10"}>
      <p className={`mb-1.5 flex gap-2 text-[0.9375rem] font-medium ${mine ? "justify-end" : ""}`}>{note && <span className="font-normal text-soft">{note}</span>}<span className="rounded bg-paper">{mine ? "You" : "Your client"}</span></p>
      <div className={`rounded-[1.25rem] p-4 sm:px-5 ${mine ? "rounded-tr-md" : "rounded-tl-md bg-[#f0f0f0]"} ${draft ? "border border-[#cfcfcf] bg-paper shadow-[0_16px_36px_-24px_rgb(0_0_0/0.35)]" : mine ? "bg-ink text-paper" : ""}`}>{children}</div>
    </div>
  );
}

/** Paste the whole reply, numbers and all. It is sorted into the brief line by line. */
function ReplyBox({ ready, onSend, sample }: { ready: boolean; onSend: (reply: string) => void; sample?: () => string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  function submit() {
    if (!/[\p{L}\p{N}]/u.test(text)) { setError("Paste your client’s reply first."); document.getElementById("their-reply")?.focus(); return; }
    onSend(text.trim());
  }
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className={`rounded-[1.25rem] border bg-paper p-4 transition-colors sm:p-5 focus-within:border-ink ${ready ? "border-ink" : "border-dashed border-edge"}`}>
      <label htmlFor="their-reply" className="font-medium">When they reply, paste it here</label>
      <p id="their-reply-help" className="text-[0.9375rem] text-soft">Paste the whole message. I’ll sort the answers into the brief.</p>
      <textarea id="their-reply" rows={3} maxLength={MAX_REQUEST} value={text} placeholder="Their reply" aria-invalid={!!error} aria-describedby={error ? "their-reply-error" : "their-reply-help"}
        onChange={(e) => { setText(e.target.value); setError(""); }} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } }}
        className="mt-3 block field-sizing-content max-h-80 min-h-22 w-full resize-none rounded-xl bg-mist p-3 outline-none placeholder:text-soft" />
      {error && <p id="their-reply-error" role="alert" className="mt-2 w-fit rounded bg-mark px-2 py-1 font-medium">{error}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <button type="submit" className={button.solid}>Add to the brief <Icon name="arrow" /></button>
        {sample && !text && <button type="button" className={button.text} onClick={() => setText(sample())}>Use a sample reply</button>}
      </div>
    </form>
  );
}
