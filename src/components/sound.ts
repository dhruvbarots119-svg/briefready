/** The bot's voice is a handful of tiny recorded clips. Pops and chimes are synthesised in the browser. */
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

/** Clips load once sound is first allowed, so they never slow the page down. */
const LINES = ["hii", "done", "gotit", "yay", "oops", "hey", "copied"] as const;
type Line = (typeof LINES)[number];
const clips = new Map<Line, Promise<AudioBuffer | null>>();
let speaking: AudioBufferSourceNode | undefined;
const clip = (ac: AudioContext, name: Line) => {
  let found = clips.get(name);
  if (!found) {
    found = fetch(`/voice/${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((b) => ac.decodeAudioData(b)).catch(() => { clips.delete(name); return null; });
    clips.set(name, found);
  }
  return found;
};

async function speak(name: Line) {
  const r = ready();
  if (!r) return;
  const [ac, dest] = r, asked = performance.now();
  LINES.forEach((l) => void clip(ac, l));
  const buffer = await clip(ac, name);
  // A line that arrives late would no longer match what the bot is doing.
  if (!buffer || isMuted() || performance.now() - asked > 1500) return;
  try { speaking?.stop(); } catch { /* Already finished. */ }
  const voice = ac.createBufferSource(), level = ac.createGain();
  voice.buffer = buffer;
  // No two lines come out exactly the same.
  voice.playbackRate.value = 0.97 + Math.random() * 0.06;
  level.gain.value = 1.9;
  voice.connect(level).connect(dest);
  voice.start();
  speaking = voice;
}

const chime = () => [784, 1047, 1319].forEach((f, i) => note(f, f, i * 0.07, 0.32, 0.16));

export const SOUNDS = {
  pop: () => note(320, 920, 0, 0.09, 0.4),
  tap: () => note(260, 520, 0, 0.06, 0.12),
  chime,
  hii: () => void speak("hii"),
  hmm: () => { note(300, 280, 0, 0.14, 0.2); note(290, 420, 0.15, 0.2, 0.2); },
  hey: () => void speak("hey"),
  yay: () => void speak("yay"),
  gotit: () => void speak("gotit"),
  copied: () => void speak("copied"),
  oops: () => void speak("oops"),
  done: () => { chime(); void speak("done"); },
};
export type SoundName = keyof typeof SOUNDS;
export const play = (name: SoundName) => SOUNDS[name]();
