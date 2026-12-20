"use client";

import { useRef, useState, type ReactNode } from "react";
import type { Status } from "@/lib/engine/types";

type IconName = "check" | "question" | "gap" | "copy" | "plus" | "trash" | "reset" | "arrow";
const PATHS: Record<IconName, ReactNode> = {
  check: <path d="m3.5 8.5 3 3 6-7" />,
  question: <path d="M5.8 6a2.2 2.2 0 1 1 3.3 1.9c-.8.4-1.1.8-1.1 1.6M8 12.2v.1" />,
  gap: <path d="M8 3.5v5.5M8 12.2v.1" />,
  copy: <path d="M6 5.5h7v8H6zM3 10.5v-8h7" />,
  plus: <path d="M8 3v10M3 8h10" />,
  trash: <path d="M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.6 9h5.8l.6-9" />,
  reset: <path d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3" />,
  arrow: <path d="M8 3v10M4 9l4 4 4-4" />,
};

export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

export const STATUS: Record<Status, { label: string; icon: IconName; tone: string }> = {
  confirmed: { label: "Confirmed", icon: "check", tone: "bg-ok-bg text-ok" },
  unclear: { label: "Unclear", icon: "question", tone: "bg-warn-bg text-warn" },
  missing: { label: "Missing", icon: "gap", tone: "bg-gap-bg text-gap" },
};

export function GrowField({ label, value, onChange, placeholder, className = "", id }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; className?: string; id?: string;
}) {
  return (
    <div className={`grow-field ${className}`} data-value={value || placeholder}>
      <textarea id={id} aria-label={label} rows={1} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export const buttonStyle = {
  primary: "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-5 font-semibold text-white transition-colors hover:bg-brand-deep disabled:bg-edge",
  quiet: "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-edge bg-sheet px-3.5 text-sm font-semibold text-ink transition-colors hover:border-brand hover:bg-canvas active:bg-line",
  icon: "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-soft transition-colors hover:bg-canvas hover:text-ink",
};

async function copyText(text: string): Promise<boolean> {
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

export function CopyButton({ label, text, primary }: { label: string; text: () => string; primary?: boolean }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onClick = async () => {
    setState((await copyText(text())) ? "done" : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2500);
  };
  return (
    <>
      <button type="button" onClick={onClick} className={primary ? buttonStyle.primary.replace("min-h-11", "min-h-10 text-sm").replace("px-5", "px-3.5") : buttonStyle.quiet}>
        <Icon name={state === "done" ? "check" : "copy"} />
        {state === "done" ? "Copied" : state === "failed" ? "Copy failed" : label}
      </button>
      <span role="status" className="sr-only">
        {state === "done" ? `${label}: copied to clipboard` : state === "failed" ? "Copy failed. Select the text and copy it by hand." : ""}
      </span>
    </>
  );
}

export function Section({ id, title, intro, actions, children }: { id: string; title: string; intro?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="rounded-xl border border-line bg-sheet">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-5 pb-4 sm:px-6">
        <div className="min-w-0 flex-1 basis-60">
          <h2 id={`${id}-title`} className="text-lg font-bold">{title}</h2>
          {intro && <p className="mt-1 text-sm text-soft">{intro}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
