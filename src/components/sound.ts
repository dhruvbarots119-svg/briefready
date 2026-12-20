/** Every sound is synthesised in the browser, so there are no audio files to load. */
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

/** A small robot voice: a buzz shaped by two filters that glide from "ha" to "ee", so it says "hii". */
function hii() {
  const r = ready();
  if (!r) return;
  const [ac, dest] = r, t = ac.currentTime + 0.02, end = t + 0.62;
  const breath = ac.createBufferSource(), noise = ac.createBuffer(1, ac.sampleRate * 0.1, ac.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  breath.buffer = noise;
  const air = ac.createGain();
  air.gain.value = 0.16;
  breath.connect(air).connect(dest);
  breath.start(t);

  const voice = ac.createOscillator(), shape = ac.createGain();
  voice.type = "sawtooth";
  voice.frequency.setValueAtTime(260, t + 0.05);
  voice.frequency.linearRampToValueAtTime(400, t + 0.26);
  voice.frequency.linearRampToValueAtTime(340, end);
  shape.gain.setValueAtTime(0.0001, t + 0.04);
  shape.gain.exponentialRampToValueAtTime(1.1, t + 0.1);
  shape.gain.setValueAtTime(1.1, t + 0.42);
  shape.gain.exponentialRampToValueAtTime(0.0001, end);
  for (const [a, b, level] of [[800, 320, 1], [1250, 2500, 0.8]]) {
    const filter = ac.createBiquadFilter(), part = ac.createGain();
    filter.type = "bandpass";
    filter.Q.value = 6;
    filter.frequency.setValueAtTime(a, t + 0.08);
    filter.frequency.exponentialRampToValueAtTime(b, t + 0.28);
    part.gain.value = level;
    voice.connect(filter).connect(part).connect(shape);
  }
  shape.connect(dest);
  voice.start(t + 0.04);
  voice.stop(end + 0.02);
}

export const SOUNDS = {
  pop: () => note(320, 920, 0, 0.09, 0.55),
  tap: () => note(260, 520, 0, 0.06, 0.22),
  hii,
  think: () => { note(520, 700, 0, 0.07, 0.3, "triangle"); note(760, 600, 0.1, 0.07, 0.3, "triangle"); },
  hmm: () => { note(230, 190, 0, 0.16, 0.5, "triangle"); note(200, 290, 0.17, 0.2, 0.5, "triangle"); },
  tada: () => {
    [523, 659, 784, 1047].forEach((f, i) => note(f, f * 1.01, i * 0.08, i === 3 ? 0.5 : 0.14, 0.55, "triangle"));
    note(300, 1000, 0.24, 0.1, 0.6);
    note(420, 1300, 0.33, 0.09, 0.45);
  },
  happy: () => { note(660, 880, 0, 0.09, 0.4, "triangle"); note(880, 1180, 0.1, 0.13, 0.4, "triangle"); },
  oops: () => { note(330, 290, 0, 0.15, 0.5, "triangle"); note(240, 160, 0.16, 0.26, 0.5, "triangle"); },
  grr: () => { note(120, 90, 0, 0.3, 0.3, "sawtooth"); },
  wobble: () => { [500, 380, 520, 340].forEach((f, i) => note(f, f * 0.8, i * 0.09, 0.1, 0.35, "triangle")); },
};
export type SoundName = keyof typeof SOUNDS;
export const play = (name: SoundName) => SOUNDS[name]();
