/** Small messages between parts of the page that don't share state: the bot and the tile bursts. */
import type { FaceName } from "./faces";
import type { SoundName } from "./sound";

export interface Reaction { face: FaceName; ms: number; say?: string; sound?: SoundName }
export interface Burst { x: number; y: number; count: number; force: number }

const send = (name: string, detail: unknown) => window.dispatchEvent(new CustomEvent(name, { detail }));
const hear = <T,>(name: string, fn: (detail: T) => void) => {
  const on = (e: Event) => fn((e as CustomEvent<T>).detail);
  addEventListener(name, on);
  return () => removeEventListener(name, on);
};

export const react = (reaction: Reaction) => send("bot:react", reaction);
export const onReact = (fn: (r: Reaction) => void) => hear("bot:react", fn);
export const burst = (b: Burst) => send("tiles:burst", b);
export const onBurst = (fn: (b: Burst) => void) => hear("tiles:burst", fn);
