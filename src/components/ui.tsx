"use client";

import { useRef, useState, type ReactNode } from "react";
import type { Status } from "@/lib/engine/types";
import { react } from "./signals";

type IconName = "check" | "question" | "copy" | "plus" | "close" | "reset" | "chevron" | "arrow" | "mic" | "send" | "listen" | "muted" | "paste" | "find" | "trash" | "back" | "print" | "moon" | "sun" | "link";
const PATHS: Record<IconName, ReactNode> = {
  check: <path d="m3.8 8.4 2.8 2.8 5.6-6.4" />,
  question: <path d="M5.9 6.1a2.1 2.1 0 1 1 3.2 1.8C8.3 8.4 8 8.8 8 9.6M8 12v.1" />,
  copy: <path d="M6 6h7v7H6zM3 10V3h7" />,
  plus: <path d="M8 3.5v9M3.5 8h9" />,
  close: <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />,
  reset: <path d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3" />,
  chevron: <path d="m4 6 4 4 4-4" />,
  mic: <path d="M8 2a2 2 0 0 1 2 2v3.5a2 2 0 0 1-4 0V4a2 2 0 0 1 2-2ZM3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2" />,
  send: <path d="M13.5 2.5 2 7.3l4.8 2 2 4.8zM6.8 9.3l6.7-6.8" />,
  listen: <path d="M2.5 6.5v3h2.7L8.5 12V4L5.2 6.5zM11 6a2.8 2.8 0 0 1 0 4M12.7 4.2a5.4 5.4 0 0 1 0 7.6" />,
  muted: <path d="M2.5 6.5v3h2.7L8.5 12V4L5.2 6.5zM11 6.2l3 3.6M14 6.2l-3 3.6" />,
  paste: <path d="M6 2.5h4v2H6zM10 3.5h2.5v10h-9v-10H6M6 8h4M6 10.5h2.5" />,
  find: <path d="M11.2 7.1a4.1 4.1 0 1 1-8.2 0 4.1 4.1 0 0 1 8.2 0ZM10.2 10.2l3.3 3.3" />,
  trash: <path d="M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.6 9h5.8l.6-9M6.8 7v4M9.2 7v4" />,
  back: <path d="M13 8H3M7 4 3 8l4 4" />,
  print: <path d="M4.5 6V2.5h7V6M4.5 11.5h-2V6h11v5.5h-2M4.5 9.5h7v4h-7z" />,
  moon: <path d="M13.3 9.6A5.8 5.8 0 0 1 6.4 2.7a5.8 5.8 0 1 0 6.9 6.9Z" />,
  sun: <path d="M10.8 8a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0ZM8 1.5v1.2M8 13.3v1.2M1.5 8h1.2M13.3 8h1.2M3.4 3.4l.9.9M11.7 11.7l.9.9M12.6 3.4l-.9.9M4.3 11.7l-.9.9" />,
  link: <path d="M6.7 9.3a2.6 2.6 0 0 0 3.7 0l2.2-2.2a2.6 2.6 0 0 0-3.7-3.7l-.9.9M9.3 6.7a2.6 2.6 0 0 0-3.7 0L3.4 8.9a2.6 2.6 0 0 0 3.7 3.7l.9-.9" />,
  arrow: <path d="M3 8h10M9 4l4 4-4 4" />,
};

export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

export const STATUS_LABEL: Record<Status, string> = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" };

/** Solid black tick, yellow question mark, empty dashed ring: distinct without colour. */
export function StatusDot({ status, className = "size-6" }: { status: Status; className?: string }) {
  const tone = {
    confirmed: "bg-ink text-paper",
    unclear: "bg-mark text-ink",
    missing: "border-[1.5px] border-dashed border-edge",
  }[status];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full ${tone} ${className}`} aria-hidden="true">
      {status === "confirmed" && <Icon name="check" className="size-3.5" />}
      {status === "unclear" && <Icon name="question" className="size-3.5" />}
    </span>
  );
}

export function GrowField({ label, value, onChange, placeholder, className = "", id }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; className?: string; id?: string;
}) {
  return (
    <div className={`grow-field ${className}`} data-value={value || placeholder}>
      <textarea id={id} aria-label={label} rows={1} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export const button = {
  solid: "press inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-base font-medium text-paper hover:bg-ink-hover disabled:opacity-40",
  mark: "press inline-flex min-h-11 items-center justify-center gap-2 rounded-full whitespace-nowrap bg-mark px-3.5 sm:px-5 text-base font-medium text-ink hover:bg-[#ffc526]",
  soft: "press inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-mist px-5 text-base font-medium text-ink hover:bg-hair",
  text: "press inline-flex min-h-11 items-center gap-1.5 rounded-full text-base font-medium underline decoration-edge underline-offset-4 hover:decoration-ink",
  icon: "press inline-flex size-10 shrink-0 items-center justify-center rounded-full text-soft hover:bg-mist hover:text-ink",
};

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard access can be blocked (older browsers, embedded views).
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0";
    const previous = document.activeElement as HTMLElement | null;
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    previous?.focus();
    return ok;
  }
}

export function CopyButton({ label, text, tone = "solid", onCopied }: { label: string; text: () => string; tone?: "solid" | "soft" | "mark"; onCopied?: () => void }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onClick = async () => {
    const ok = await copyText(text());
    setState(ok ? "done" : "failed");
    react(ok ? { face: "love", ms: 1800, say: "Copied!" } : { face: "sad", ms: 1800, say: "Uh oh" });
    if (ok) onCopied?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2500);
  };
  return (
    <>
      <button type="button" onClick={onClick} className={button[tone]}>
        <Icon name={state === "done" ? "check" : "copy"} />
        {state === "done" ? "Copied" : state === "failed" ? "Copy failed" : label}
      </button>
      <span role="status" className="sr-only">
        {state === "done" ? `${label}: copied to clipboard` : state === "failed" ? "Copy failed. Select the text and copy it by hand." : ""}
      </span>
    </>
  );
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className={button.icon} aria-label={label} title="Remove" onClick={onClick}><Icon name="close" /></button>;
}
