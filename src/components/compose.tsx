"use client";

import { useEffect, useRef, useState, type PointerEvent, type Ref } from "react";
import { GHOSTS, SAMPLES } from "@/lib/samples";
import { MAX_REQUEST } from "@/lib/schema";
import { calmMotion } from "./plane";
import { button, Icon } from "./ui";

interface Recognition { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((e: { error?: string }) => void) | null; onend: (() => void) | null }
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

/** Every phone and computer has its own dictation, so a browser without it still leaves a way to talk. */
function deviceDictation() {
  const ua = navigator.userAgent;
  if (/iphone|ipad|android/i.test(ua)) return "This browser can’t listen by itself. Tap the microphone on your keyboard to speak instead.";
  if (/mac/i.test(ua)) return "This browser can’t listen by itself. Choose Edit, then Start Dictation, to speak instead.";
  if (/windows/i.test(ua)) return "This browser can’t listen by itself. Press Windows + H to speak instead.";
  return "This browser can’t listen by itself. Please type or paste the message.";
}
const TROUBLE: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser’s settings for this site, or type the message.",
  "audio-capture": "I can’t find a microphone. You can type the message instead.",
  "no-speech": "I didn’t hear anything. Try again, or type the message.",
  network: "Listening needs an internet connection. You can type the message instead.",
};

export function Compose({ value, onChange, onSubmit, error, onError, folding, inputRef, onListening }: {
  value: string; onChange: (v: string) => void; onSubmit: (text: string, example: boolean) => void;
  error: string; onError: (message: string) => void; folding: boolean; inputRef: Ref<HTMLTextAreaElement>; onListening: (on: boolean) => void;
}) {
  const [listening, setOn] = useState(false);
  const setListening = (on: boolean) => { setOn(on); onListening(on); };
  const turn = useRef(0);
  const recognition = useRef<Recognition | null>(null);
  useEffect(() => () => recognition.current?.stop(), []);

  const example = () => onSubmit(GHOSTS[turn.current++ % GHOSTS.length], true);
  // An empty box says so, next to the box, and offers the example instead of guessing.
  const submit = () => {
    recognition.current?.stop();
    onSubmit(value, false);
  };
  function speak() {
    if (recognition.current) { recognition.current.stop(); return; }
    const w = window as SpeechWindow, Speech = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Speech) { onError(deviceDictation()); document.getElementById("request")?.focus(); return; }
    const r = new Speech();
    Object.assign(r, { lang: "en-IN", interimResults: true, continuous: true });
    // Speech is added after anything already typed.
    const before = value.trim() ? `${value.trimEnd()} ` : "";
    r.onresult = (e) => onChange((before + Array.from(e.results, (x) => x[0].transcript).join(" ")).slice(0, MAX_REQUEST));
    r.onerror = (e) => { if (e.error !== "aborted") onError(TROUBLE[e.error ?? ""] ?? "I couldn’t hear that. You can type it instead."); };
    r.onend = () => { recognition.current = null; setListening(false); };
    recognition.current = r;
    r.start();
    setListening(true);
  }

  // The stack leans towards the mouse.
  function lean(e: PointerEvent<HTMLFormElement>) {
    if (e.pointerType !== "mouse" || calmMotion()) return;
    const form = e.currentTarget, box = form.getBoundingClientRect();
    form.style.setProperty("--lean-x", `${(0.5 - (e.clientY - box.top) / box.height) * 12}deg`);
    form.style.setProperty("--lean-y", `${((e.clientX - box.left) / box.width - 0.5) * 12}deg`);
  }
  function settle(e: PointerEvent<HTMLFormElement>) {
    e.currentTarget.style.removeProperty("--lean-x");
    e.currentTarget.style.removeProperty("--lean-y");
  }

  const left = MAX_REQUEST - value.length;
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!folding) submit(); }} onPointerMove={lean} onPointerLeave={settle} className="stack mx-auto w-full max-w-[31rem]">
      <div className={`sheet ${folding ? "fold" : ""}`}>
        <div className="sheet-top p-5 text-left">
          <label htmlFor="request" className="sr-only">Your client’s message</label>
          <textarea
            ref={inputRef} id="request" value={value} rows={3} maxLength={MAX_REQUEST} placeholder="Your client said what?"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !folding) { e.preventDefault(); submit(); } }}
            aria-invalid={!!error} aria-describedby={error ? "request-error request-help" : "request-help"}
            className="block w-full resize-none bg-transparent text-[1.0625rem] leading-7 outline-none placeholder:text-soft"
          />
          <p id="request-help" className="sr-only">Paste what your client sent you, then choose Get my questions.</p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <button type="button" onClick={speak} aria-pressed={listening} aria-label={listening ? "Stop listening" : "Speak the message"}
              className={`press inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-base font-medium sm:px-4 ${listening ? "bg-mark" : "bg-mist hover:bg-hair"}`}>
              <Icon name="mic" /><span className="hidden sm:inline">{listening ? "Listening" : "Speak"}</span>
            </button>
            <button type="submit" disabled={folding} className={`${button.solid} grow sm:grow-0`}>Get my questions <Icon name="arrow" /></button>
          </div>
        </div>
      </div>
      <p className="relative mt-8 min-h-11 text-base">
        {error ? <span className="inline-flex flex-wrap items-center justify-center gap-x-3"><span id="request-error" role="alert" className="rounded bg-mark px-2 py-1 font-medium">{error}</span>{!value.trim() && <button type="button" disabled={folding} onClick={example} className={button.text}>Try an example</button>}</span>
          : left < MAX_REQUEST * 0.2 ? <span className="text-soft">{left.toLocaleString("en-IN")} characters left</span>
          : null}
      </p>
      {!value && !error && (
        <div className="relative -mt-8 flex flex-col items-center gap-3">
          <p id="samples-label" className="text-base text-soft">No message yet? Try one:</p>
          <ul aria-labelledby="samples-label" className="flex max-w-[34rem] flex-wrap justify-center gap-2">
            {SAMPLES.map((s) => (
              <li key={s.id}>
                <button type="button" disabled={folding} onClick={() => onSubmit(s.text, true)}
                  className="press min-h-11 rounded-full border border-hair bg-paper/70 px-4 text-[0.9375rem] font-medium backdrop-blur hover:border-ink hover:bg-mark disabled:opacity-50">
                  {s.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
