"use client";

import { useEffect, useRef } from "react";
import { calmMotion, cellFont, drawPlane, fit, turn, type Tone } from "./plane";

export type Mood = "idle" | "working" | "done";
const TILE = 8;
const COMPACT = 1100;
const QUARTER = Math.PI / 2;

interface Plane { home: [number, number]; small: [number, number] | null; rest: number; size: number; tone: Tone; x: number; y: number; angle: number; trail: [number, number, number][] }
const FLEET: Omit<Plane, "x" | "y" | "angle" | "trail">[] = [
  { home: [0.16, 0.27], small: null, rest: 0.35, size: 66, tone: "gold" },
  { home: [0.84, 0.22], small: [0.07, 0.95], rest: 2.75, size: 74, tone: "paper" },
  { home: [0.14, 0.73], small: null, rest: -0.5, size: 78, tone: "paper" },
  { home: [0.86, 0.75], small: [0.84, 0.96], rest: -2.5, size: 68, tone: "gold" },
];

/** Planes drift around the page, dodge the pointer and circle the status text while a message is being read. */
export function Sky({ mood }: { mood: Mood }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const moodRef = useRef(mood);
  const redraw = useRef<() => void>(undefined);

  useEffect(() => {
    moodRef.current = mood;
    redraw.current?.();
  }, [mood]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const calm = calmMotion(), font = cellFont();
    let w = 0, h = 0, frame = 0, began = 0, mx = -999, my = -999;
    let ctx: CanvasRenderingContext2D | null = null;
    const planes: Plane[] = FLEET.map((p) => ({ ...p, x: 0, y: 0, angle: p.rest, trail: [] }));
    const spot = (p: Plane) => (w < COMPACT ? p.small : p.home);

    const land = () => {
      w = innerWidth;
      h = innerHeight;
      ctx = fit(el, w, h);
      for (const p of planes) {
        const [u, v] = spot(p) ?? p.home;
        Object.assign(p, { x: u * w, y: v * h, angle: p.rest, trail: [] });
      }
      // Planes with no place on a small screen wait just outside it, one on each side.
      planes.filter((p) => !spot(p)).forEach((p, i) => Object.assign(p, { x: i ? w + 90 : -90, y: h * 0.27 }));
    };
    /** The ring sits around the status text, which is centred in the main area. */
    const ringAround = () => {
      const box = document.querySelector("main")?.getBoundingClientRect();
      const top = box?.top ?? 0, tall = box?.height ?? h;
      return { cx: w / 2, cy: top + tall / 2, rx: Math.min(w * 0.39, 280), ry: Math.max(90, Math.min(170, tall / 2 - 50)) };
    };
    /** Evenly spaced places on the ring, each given to the nearest plane so that none cross. */
    const slots = new Map<Plane, number>();
    const lineUp = ({ cx, cy }: { cx: number; cy: number }) => {
      const order = planes.map((p) => ({ p, a: Math.atan2(p.y - cy, p.x - cx) })).sort((m, n) => m.a - n.a);
      const base = order.reduce((sum, { a }, k) => sum + a - k * QUARTER, 0) / order.length;
      order.forEach(({ p }, k) => slots.set(p, base + k * QUARTER));
    };
    const step = (t: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      const racing = moodRef.current === "working" && !calm;
      const ring = racing ? ringAround() : null;
      if (ring && !began) { began = t; lineUp(ring); }
      if (!ring) began = 0;
      const small = w < 700, scale = small ? (racing ? 0.5 : 0.75) : racing ? 0.85 : 1, tile = small && racing ? 5 : TILE;
      planes.forEach((p, i) => {
        const at = spot(p);
        // Planes would only peek out between the panels while someone is working.
        if (!racing && (!at || moodRef.current === "done" || (w < COMPACT && moodRef.current !== "idle"))) return;
        let tx: number, ty: number;
        if (ring) {
          const a = slots.get(p)! + (t - began) / 800;
          tx = ring.cx + Math.cos(a) * ring.rx;
          ty = ring.cy + Math.sin(a) * ring.ry;
        } else {
          const k = calm ? 0 : t / 5200 + i * 2;
          tx = at![0] * w + Math.cos(k) * 30;
          ty = at![1] * h + Math.sin(k * 1.3) * 22;
          const ex = tx - mx, ey = ty - my, gap = Math.hypot(ex, ey) || 1;
          if (gap < 190) {
            tx += (ex / gap) * (190 - gap) * 0.5;
            ty += (ey / gap) * (190 - gap) * 0.5;
          }
        }
        const ease = racing ? 0.09 : 0.04, vx = (tx - p.x) * ease, vy = (ty - p.y) * ease, speed = Math.hypot(vx, vy);
        p.x += vx;
        p.y += vy;
        p.angle = turn(p.angle, speed > 1.4 ? Math.atan2(vy, vx) : p.rest + (calm ? 0 : Math.sin(t / 2100 + i) * 0.07), 0.12);
        if (speed > 1.4) p.trail.push([p.x - Math.cos(p.angle) * p.size * 0.7, p.y - Math.sin(p.angle) * p.size * 0.7, 1]);
        p.trail = p.trail.map(([a, b, life]): [number, number, number] => [a, b, life - 0.03]).filter((q) => q[2] > 0);
        for (const [a, b, life] of p.trail) {
          ctx!.globalAlpha = life * 0.6;
          ctx!.fillStyle = p.tone === "gold" ? "#d9a91c" : "#8d8d8d";
          ctx!.fillRect(Math.round(a / TILE) * TILE + 3, Math.round(b / TILE) * TILE + 3, 2, 2);
        }
        ctx!.globalAlpha = 1;
        drawPlane(ctx!, { x: p.x, y: p.y, angle: p.angle, size: p.size * scale, tile, tone: p.tone, font });
      });
    };
    const loop = (t: number) => {
      step(t);
      frame = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent) => { mx = e.clientX; my = e.clientY; };
    const onSize = () => {
      // Phone toolbars change the height while scrolling. Only a new width needs a fresh layout.
      if (innerWidth === w && Math.abs(innerHeight - h) < 160) return;
      land();
      if (calm) step(0);
    };
    land();
    if (calm) {
      redraw.current = () => step(0);
      step(0);
    } else frame = requestAnimationFrame(loop);
    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("resize", onSize);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("pointermove", onMove);
      removeEventListener("resize", onSize);
    };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 size-full" />;
}
