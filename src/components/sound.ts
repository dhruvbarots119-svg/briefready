/** The bot's voice is a handful of tiny recorded clips. Pops and chimes are synthesised in the browser. */
import { lineId, PHRASES, SPOKEN } from "./voice-lines";

const KEY = "briefready-muted";
let audio: AudioContext | undefined, out: GainNode | undefined;
let muted: boolean | undefined;
const watchers = new Set<() => void>();

export const isMuted = () => {
  if (muted === undefined) {
    try { muted = localStorage.getItem(KEY) === "1"; } catch { muted = false; }
  }
  return muted;
};
export function setMuted(value: boolean) {
  muted = value;
  try { localStorage.setItem(KEY, value ? "1" : "0"); } catch { /* Private windows may refuse storage. */ }
  watchers.forEach((w) => w());
}
export const watchMuted = (fn: () => void) => { watchers.add(fn); return () => { watchers.delete(fn); }; };

/** Browsers only allow sound after the visitor has clicked, tapped or typed. */
export const canPlay = () => !!navigator.userActivation?.hasBeenActive;

function ready(): [AudioContext, GainNode] | null {
  if (isMuted() || !canPlay() || !window.AudioContext) return null;
  if (!audio || !out) {
    audio = new AudioContext();
    out = audio.createGain();
    out.gain.value = 0.32;
    out.connect(audio.createDynamicsCompressor()).connect(audio.destination);
  }
  if (audio.state === "suspended") void audio.resume();
  return [audio, out];
}

/** One note that slides between two pitches and fades out. */
function note(from: number, to: number, at: number, length: number, level = 1, type: OscillatorType = "sine") {
  const r = ready();
  if (!r) return;
  const [ac, dest] = r, t = ac.currentTime + 0.01 + at, osc = ac.createOscillator(), gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(dest);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

/** Clips load when they are first needed, or just before for the everyday ones. */
const clips = new Map<string, Promise<AudioBuffer | null>>();
let speaking: { voice: AudioBufferSourceNode; level: GainNode } | undefined;
const clip = (ac: AudioContext, id: string) => {
  let found = clips.get(id);
  if (!found) {
    found = fetch(`/voice/${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((b) => ac.decodeAudioData(b)).catch(() => { clips.delete(id); return null; });
    clips.set(id, found);
  }
  return found;
};

/** Says the words in the bot's speech bubble, so the voice and the bubble always match. */
export async function speak(text: string) {
  const id = lineId(text), r = ready();
  if (!r || !SPOKEN.has(id)) return;
  const [ac, dest] = r, asked = performance.now();
  const loading = clip(ac, id);
  PHRASES.forEach((p) => void clip(ac, p));
  const buffer = await loading;
  // A line that arrives late would no longer match what the bot is doing.
  if (!buffer || isMuted() || performance.now() - asked > 1500) return;
  const t = ac.currentTime;
  if (speaking) {
    // Fade the last line out rather than cutting it off with a click.
    speaking.level.gain.setTargetAtTime(0, t, 0.02);
    speaking.voice.stop(t + 0.12);
  }
  const voice = ac.createBufferSource(), level = ac.createGain();
  voice.buffer = buffer;
  // No two lines come out exactly the same.
  voice.playbackRate.value = 0.98 + Math.random() * 0.04;
  level.gain.value = 1.7;
  voice.connect(level).connect(dest);
  voice.start(t);
  speaking = { voice, level };
}

export const SOUNDS = {
  pop: () => note(320, 920, 0, 0.09, 0.3),
  tap: () => note(260, 520, 0, 0.06, 0.1),
  chime: () => [784, 1047, 1319].forEach((f, i) => note(f, f, i * 0.07, 0.32, 0.1)),
};
export type SoundName = keyof typeof SOUNDS;
export const play = (name: SoundName) => SOUNDS[name]();
