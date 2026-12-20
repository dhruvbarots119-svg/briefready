"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { GHOSTS } from "@/lib/samples";
import { MAX_REQUEST } from "@/lib/schema";
import { calmMotion } from "./plane";
import { button, Icon } from "./ui";

interface Recognition { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null }
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

/** Example messages that type themselves in while the box is empty. */
function useGhost(active: boolean) {
  const [state, setState] = useState({ index: 0, shown: GHOSTS[0].length });
  useEffect(() => {
    if (!active || calmMotion()) return;
    const full = GHOSTS[state.index].length, done = state.shown >= full;
    const timer = setTimeout(() => setState((s) => (done ? { index: (s.index + 1) % GHOSTS.length, shown: 0 } : { ...s, shown: s.shown + 1 })), done ? 2600 : 38);
    return () => clearTimeout(timer);
  }, [active, state]);
  return { full: GHOSTS[state.index], typed: GHOSTS[state.index].slice(0, state.shown) };
}

export function Compose({ value, onChange, onSubmit, error, onError, folding, inputRef }: {
  value: string; onChange: (v: string) => void; onSubmit: (text: string, example: boolean) => void;
  error: string; onError: (message: string) => void; folding: boolean; inputRef: Ref<HTMLTextAreaElement>;
}) {
  const ghost = useGhost(!value && !folding);
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  useEffect(() => () => recognition.current?.stop(), []);

  // An empty box is never a dead end: it sends the example being typed.
  const submit = () => {
    recognition.current?.stop();
    if (value.trim()) onSubmit(value, false);
    else onSubmit(ghost.full, true);
  };
  function speak() {
    if (recognition.current) { recognition.current.stop(); return; }
    const w = window as SpeechWindow, Speech = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Speech) { onError("This browser can’t listen. Please type or paste the message."); return; }
    const r = new Speech();
    Object.assign(r, { lang: "en-IN", interimResults: true, continuous: true });
    r.onresult = (e) => onChange(Array.from(e.results, (x) => x[0].transcript).join(" ").slice(0, MAX_REQUEST));
    r.onerror = () => onError("I couldn’t hear that. You can type it instead.");
    r.onend = () => { recognition.current = null; setListening(false); };
    recognition.current = r;
    r.start();
    setListening(true);
  }

  const left = MAX_REQUEST - value.length;
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!folding) submit(); }} className="mx-auto w-full max-w-[31rem]">
      <div className={`sheet ${folding ? "fold" : ""}`}>
        <div className="sheet-top p-5 text-left">
          <label htmlFor="request" className="text-base font-medium">Your client’s message</label>
          <textarea
            ref={inputRef} id="request" value={value} rows={3} maxLength={MAX_REQUEST} placeholder={ghost.typed}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !folding) { e.preventDefault(); submit(); } }}
            aria-invalid={!!error} aria-describedby={error ? "request-error request-help" : "request-help"}
            className="mt-1 block w-full resize-none bg-transparent text-[1.0625rem] leading-7 outline-none placeholder:text-soft"
          />
          <p id="request-help" className="sr-only">Paste what your client sent you. Leave it empty to try an example.</p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <button type="button" onClick={speak} aria-pressed={listening} aria-label={listening ? "Stop listening" : "Speak the message"}
              className={`press inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-base font-medium sm:px-4 ${listening ? "bg-mark" : "bg-mist hover:bg-hair"}`}>
              <Icon name="mic" /><span className="hidden sm:inline">{listening ? "Listening" : "Speak"}</span>
            </button>
            <button type="submit" disabled={folding} className={`${button.solid} grow sm:grow-0`}>Get my questions <Icon name="arrow" /></button>
          </div>
        </div>
      </div>
      <p className="relative mt-6 min-h-6 text-base">
        {error ? <span id="request-error" role="alert" className="rounded bg-mark px-2 py-1 font-medium">{error}</span>
          : left < MAX_REQUEST * 0.2 && <span className="text-soft">{left.toLocaleString("en-IN")} characters left</span>}
      </p>
    </form>
  );
}
