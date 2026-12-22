"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { COLS, FACES, plot, ROWS, type Face, type FaceName } from "./faces";
import { calmMotion, cellFont, letterAt } from "./plane";
import { burst, onReact, type Reaction } from "./signals";
import { isDark, watchTheme } from "./theme";
import { canPlay, play, speak } from "./sound";

export type BotMood = "idle" | "listen" | "watch" | "think" | "done";
const W = 276, H = 174, S = 6;
// The head in tiles: 30 wide and 20 tall, with the screen three tiles in from its edge.
const HX = 48, HY = 30, HW = 30, HH = 20;
const SX = HX + 3 * S, SY = HY + 3 * S;
const THINKING: FaceName[] = ["read", "date", "budget", "doubt", "write"];

/** What the bot does when someone pokes it. */
const POKES: Reaction[] = [
  { face: "wink", ms: 1500, say: "Hey!" },
  { face: "love", ms: 1700, say: "Aww" },
  { face: "dizzy", ms: 1600, say: "Uh oh" },
  { face: "cool", ms: 1900, say: "Easy." },
  { face: "star", ms: 1700, say: "Yay!" },
];

type Spot = [number, number];
/** Where each hand rests for a pose, in canvas pixels. */
function hands(pose: Face["pose"], t: number): [Spot, Spot] {
  const low: [Spot, Spot] = [[25, 118], [251, 118]];
  if (pose === "wave") return [low[0], [256 + Math.sin(t / 95) * 9, 52 + Math.cos(t / 95) * 3]];
  if (pose === "up") return [[22, 46 + Math.sin(t / 80) * 8], [254, 46 - Math.sin(t / 80) * 8]];
  if (pose === "chin") return [low[0], [188 + Math.sin(t / 160) * 3, 152 + Math.abs(Math.sin(t / 160)) * -4]];
  if (pose === "shrug") return [[20, 92], [256, 92]];
  return [[low[0][0], low[0][1] + Math.sin(t / 700) * 3], [low[1][0], low[1][1] + Math.sin(t / 700 + 1) * 3]];
}

/** The parts that never change are drawn once: a tiled shell, its antennas, ears and dark screen. */
function buildShell(font: string) {
  // Black parts would vanish on a dark page, so they lighten to charcoal.
  const black = isDark() ? "#3d3d3d" : "#141414";
  const c = document.createElement("canvas"), d = 2;
  c.width = W * d;
  c.height = H * d;
  const g = c.getContext("2d");
  if (!g) return c;
  g.scale(d, d);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `500 5px ${font}`;
  const tile = (x: number, y: number, fill: string, ink: string, i: number, j: number) => {
    g.fillStyle = fill;
    g.fillRect(x + 0.3, y + 0.3, S - 0.6, S - 0.6);
    g.fillStyle = ink;
    g.fillText(letterAt(i, j), x + S / 2, y + S / 2 + 0.3);
  };
  // A soft corner: cells outside the rounded outline are skipped.
  const round = (i: number, j: number, w: number, h: number, r: number) => {
    const dx = Math.max(r - i - 0.5, i + 0.5 - (w - r), 0), dy = Math.max(r - j - 0.5, j + 0.5 - (h - r), 0);
    return dx * dx + dy * dy <= r * r;
  };
  for (const [x, lean] of [[HX + 6 * S, -1], [HX + 23 * S, 1]]) for (let j = 0; j < 3; j++) tile(x + (j === 2 ? lean * S : 0), HY - (j + 1) * S, black, "#8f8f8f", 3, j);
  for (const x of [HX - 2 * S, HX + HW * S]) for (let i = 0; i < 2; i++) for (let j = 0; j < 7; j++) {
    const outer = x < HX ? i === 0 : i === 1;
    if (outer && (j === 0 || j === 6)) continue;
    tile(x + i * S, HY + (j + 7) * S, outer ? "#ffd257" : black, outer ? "#6b4e00" : "#8f8f8f", i, j);
  }
  for (let j = 0; j < HH; j++) for (let i = 0; i < HW; i++) {
    if (!round(i, j, HW, HH, 6)) continue;
    const x = HX + i * S, y = HY + j * S;
    const inScreen = i >= 2 && j >= 2 && i < HW - 2 && j < HH - 2 && round(i - 2, j - 2, HW - 4, HH - 4, 4.5);
    if (inScreen) continue;
    // Light falls from the top left, as on the planes.
    const shade = i + j * 1.6;
    const [fill, ink] = j < 1 || shade < 12 ? ["#f1f1f1", "#7a7a7a"] : shade < 40 ? ["#dedede", "#666"] : ["#c6c6c6", "#555"];
    tile(x, y, fill, ink, i, j);
  }
  g.fillStyle = "#0a0a0a";
  g.beginPath();
  g.roundRect(HX + 2 * S, HY + 2 * S, (HW - 4) * S, (HH - 4) * S, 4 * S);
  g.fill();
  g.fillStyle = "#2b2b2b";
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) if (round(i, j, COLS, ROWS, 3.5)) g.fillText(letterAt(i, j), SX + (i + 0.5) * S, SY + (j + 0.5) * S);
  g.strokeStyle = "rgb(255 255 255 / 0.5)";
  g.lineWidth = 2;
  g.lineCap = "round";
  g.beginPath();
  g.arc(HX + 6.5 * S, HY + 6.5 * S, 3.2 * S, Math.PI * 1.06, Math.PI * 1.36);
  g.stroke();
  return c;
}

/** A small robot made of letter tiles. It watches, thinks, celebrates and answers when poked. */
export function Bot({ mood, stage, small, glance }: { mood: BotMood; stage: number; small: boolean; glance: number | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const before = useRef<DOMRect | null>(null);
  const state = useRef({ mood, stage, glance });
  const refresh = useRef<() => void>(undefined);
  const pokes = useRef(0);
  const [say, setSay] = useState("");

  useEffect(() => {
    state.current = { mood, stage, glance };
    refresh.current?.();
  }, [mood, stage, glance]);

  // When the layout changes, glide from the old place to the new one.
  const place = mood === "think" ? "centre" : small ? "top" : "box";
  useLayoutEffect(() => {
    const el = holder.current;
    if (!el) return;
    const now = el.getBoundingClientRect(), was = before.current;
    if (was && !calmMotion()) {
      const dx = was.left + was.width / 2 - now.left - now.width / 2, dy = was.top + was.height / 2 - now.top - now.height / 2;
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${was.width / now.width})` }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    }
  }, [place]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const calm = calmMotion(), font = cellFont(), born = performance.now();
    const glow = new Float32Array(COLS * ROWS), want = new Float32Array(COLS * ROWS);
    const at: [Spot, Spot] = hands("rest", 0);
    let shell = buildShell(font), night = isDark();
    let ctx: CanvasRenderingContext2D | null = null, frame = 0, last = 0, mx = innerWidth / 2, my = innerHeight / 2, lookX = 0, lookY = 0, tilt = 0;
    let blinkAt = born + 4200, active = born, acting: (Reaction & { until: number }) | null = null, hop = -9999, quiet: ReturnType<typeof setTimeout> | undefined;

    const act = (r: Reaction) => {
      acting = { ...r, until: performance.now() + r.ms };
      active = hop = performance.now();
      if (r.sound) play(r.sound);
      clearTimeout(quiet);
      setSay(r.say ?? "");
      if (r.say) void speak(r.say);
      if (r.say) quiet = setTimeout(() => setSay(""), r.ms);
      if (calm) { draw(performance.now()); setTimeout(() => draw(performance.now()), r.ms + 20); }
    };
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      el.width = Math.round(el.clientWidth * d);
      el.height = Math.round(el.clientHeight * d);
      ctx = el.getContext("2d");
      ctx?.setTransform(el.width / W, 0, 0, el.height / H, 0, 0);
      if (calm) draw(performance.now());
    };

    const draw = (t: number) => {
      if (!ctx) return;
      const g = ctx, { mood: now, stage: step, glance: caret } = state.current, age = calm ? 9999 : t - born;
      if (acting && t > acting.until) acting = null;
      const thinking = now === "think";
      if (now !== "idle") active = t;
      const name: FaceName = thinking ? THINKING[step] : acting ? acting.face : age < 1500 ? "hii" : now === "watch" ? "watch" : now === "listen" ? "listen" : now === "idle" && t - active > 26000 && !calm ? "sleep" : now === "done" ? "happy" : "idle";
      const face: Face = FACES[name];

      // Eyes follow the pointer, or the words being typed.
      const box = before.current = el.getBoundingClientRect(), k = calm ? 1 : 0.16;
      const px = Math.max(-1, Math.min(1, (mx - box.left - box.width / 2) / 420)), py = Math.max(-1, Math.min(1, (my - box.top - box.height / 2) / 320));
      let ex = 0, ey = 0;
      if (name === "read") ex = Math.sin(t / 130) * 3;
      else if (name === "write") { ex = Math.sin(t / 90); ey = 1; }
      else if (caret !== null && face.looks) { ex = caret * 3; ey = 2; }
      else if (face.looks && !calm) { ex = px * 3; ey = py * 2; }
      lookX += (ex - lookX) * k;
      lookY += (ey - lookY) * k;
      tilt += ((thinking ? Math.sin(t / 380) * 0.05 : face.pose === "rest" ? px * 0.045 : Math.sin(t / 150) * 0.045) - tilt) * 0.12;
      if (t > blinkAt + 130) blinkAt = t + 1800 + Math.random() * 3200;
      const blink = !!face.blinks && !calm && t > blinkAt;
      plot(want, face, Math.round(lookX), Math.round(lookY), blink, name === "greet" ? (Math.sin(t / 70) + 1) / 2 : 0);

      const jump = calm ? 0 : Math.max(0, Math.sin(Math.min(1, (t - hop) / 420) * Math.PI)) * 9;
      const float = calm ? 0 : Math.sin(t / 620) * 2 - jump;
      g.clearRect(0, 0, W, H);
      // A dotted shadow on the paper below, smaller as the bot lifts.
      const spread = 11 - jump * 0.45;
      for (let i = -12; i <= 12; i++) for (let j = 0; j < 2; j++) if ((i / spread) ** 2 + ((j - 0.5) / 1.4) ** 2 < 1 && (i + j) % 2 === 0) {
        g.fillStyle = night ? "#3a3a3a" : "#d4d4d4";
        g.fillRect(W / 2 + i * S, 163 + j * S, 3, 3);
      }
      g.save();
      g.translate(W / 2, 90 + float);
      g.rotate(calm ? 0 : tilt);
      g.translate(-W / 2, -90);
      g.drawImage(shell, 0, 0, W, H);

      // Antenna tips: steady when idle, taking turns while thinking.
      [HX + 5 * S, HX + 24 * S].forEach((x, i) => {
        const on = thinking ? Math.sin(t / 110 + i * Math.PI) > 0 : true;
        g.fillStyle = on ? "#ffd257" : "#8a6a12";
        g.fillRect(x - 2, HY - 4 * S - 3, 10, 9);
        g.strokeStyle = "#141414";
        g.lineWidth = 1;
        g.strokeRect(x - 2, HY - 4 * S - 3, 10, 9);
      });

      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `600 5px ${font}`;
      const open = Math.max(0, Math.min(1, (age - 150) / 380));
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
        const n = j * COLS + i, x = SX + i * S, y = SY + j * S;
        let aim = want[n];
        // Switching on: the picture opens out from a bright line.
        if (open < 1) aim = Math.abs(j - 6.5) < open * 7 ? Math.max(aim, Math.random() * 0.5) : 0;
        else if (thinking && !aim && (i * 7 + j * 3 + Math.floor(t / 60)) % 29 === 0 && i > 1 && i < COLS - 2) aim = 0.28;
        glow[n] = calm ? aim : glow[n] + (aim - glow[n]) * (aim > glow[n] ? 0.5 : 0.28);
        if (glow[n] < 0.04) continue;
        g.globalAlpha = glow[n];
        g.fillStyle = "#ffd257";
        g.fillRect(x + 0.35, y + 0.35, S - 0.7, S - 0.7);
        g.fillStyle = "#d9a520";
        g.fillText(letterAt(i + (thinking ? Math.floor(t / 90) : 0), j), x + S / 2, y + S / 2 + 0.3);
      }
      g.globalAlpha = 1;
      g.restore();

      g.font = `600 5px ${font}`;
      hands(face.pose, calm ? 0 : t).forEach(([hx, hy], i) => {
        at[i][0] += (hx - at[i][0]) * (calm ? 1 : 0.24);
        at[i][1] += (hy + float * 0.6 - at[i][1]) * (calm ? 1 : 0.24);
        for (let a = -2; a < 2; a++) for (let b = -2; b < 2; b++) {
          if ((a === -2 || a === 1) && (b === -2 || b === 1)) continue;
          const x = at[i][0] + a * S, y = at[i][1] + b * S;
          g.fillStyle = a + b < -1 ? "#ffd257" : "#f2b81f";
          g.fillRect(x + 0.3, y + 0.3, S - 0.6, S - 0.6);
          g.fillStyle = "#6b4e00";
          g.fillText(letterAt(a + i * 5, b), x + S / 2, y + S / 2 + 0.3);
        }
      });

      // Sleeping: letters drift up.
      if (name === "sleep") for (let i = 0; i < 3; i++) {
        const p = ((t / 2400 + i / 3) % 1);
        g.globalAlpha = Math.sin(p * Math.PI);
        g.fillStyle = night ? "#f4f4f4" : "#0a0a0a";
        g.font = `600 ${9 + p * 7}px ${font}`;
        g.fillText("z", 222 + p * 22, 44 - p * 34);
      }
      g.globalAlpha = 1;
    };

    const loop = (t: number) => {
      if (t - last > 24) { last = t; draw(t); }
      frame = requestAnimationFrame(loop);
    };
    const greet = (): Reaction => ({ face: "greet", ms: 2400, say: "Hii!" });
    const wake = () => { active = performance.now(); };
    const onMove = (e: PointerEvent) => { mx = e.clientX; my = e.clientY; wake(); };
    // Sound is only allowed after a first touch, so the spoken "hii" waits for it if needed.
    let owed = !canPlay();
    const onFirst = () => {
      if (!owed || !canPlay()) return;
      owed = false;
      if (state.current.mood === "idle") act(greet());
    };

    size();
    const sized = new ResizeObserver(size);
    sized.observe(el);
    refresh.current = () => {
      wake();
      // Work interrupts small talk.
      if (acting && (state.current.mood === "watch" || state.current.mood === "think")) { acting = null; setSay(""); }
      if (calm) draw(performance.now());
    };
    const unwatch = watchTheme(() => { shell = buildShell(font); night = isDark(); if (calm) draw(performance.now()); });
    const hello = setTimeout(() => { if (state.current.mood === "idle") act(greet()); }, calm ? 0 : 1400);
    const unhear = onReact(act);
    if (!calm) frame = requestAnimationFrame(loop);
    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("pointerup", onFirst);
    addEventListener("keydown", onFirst);
    addEventListener("keydown", wake);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(hello);
      clearTimeout(quiet);
      sized.disconnect();
      unhear();
      unwatch();
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onFirst);
      removeEventListener("keydown", onFirst);
      removeEventListener("keydown", wake);
    };
  }, []);

  function poke() {
    if (mood === "think" || mood === "watch") return;
    const r = canvas.current!.getBoundingClientRect();
    burst({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: 26, force: 5 });
    const pick = POKES[pokes.current++ % POKES.length];
    // After the greeting that a first click may trigger.
    setTimeout(() => window.dispatchEvent(new CustomEvent("bot:react", { detail: pick })), 0);
  }

  return (
    <div ref={holder} className={`relative ${small ? "shrink-0" : "mx-auto"} ${small ? "w-32" : "w-54 sm:w-69"}`}>
      <button type="button" onClick={poke} aria-label="Poke the bot" data-quiet className="block w-full rounded-3xl">
        <canvas ref={canvas} aria-hidden="true" className="block aspect-[276/174] w-full" />
      </button>
      {say && (
        <span key={say} aria-hidden="true" className="bubble pointer-events-none absolute bottom-[78%] left-[80%] z-10 rounded-lg rounded-bl-none bg-ink px-2.5 py-1 text-sm whitespace-nowrap text-mark" style={{ fontFamily: "var(--font-cells)" }}>{say}</span>
      )}
    </div>
  );
}
