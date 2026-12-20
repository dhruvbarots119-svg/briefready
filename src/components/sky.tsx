"use client";

import { useEffect, useRef } from "react";
import { calmMotion, cellFont, drawPlane, fit, turn, type Tone } from "./plane";

export type Mood = "idle" | "working" | "done";
const TILE = 11;
const COMPACT = 1100;

interface Plane { home: [number, number]; small: [number, number] | null; rest: number; size: number; tone: Tone; x: number; y: number; angle: number; trail: [number, number, number][] }
const FLEET: Omit<Plane, "x" | "y" | "angle" | "trail">[] = [
  { home: [0.13, 0.26], small: null, rest: 0.35, size: 118, tone: "gold" },
  { home: [0.87, 0.21], small: [0.07, 0.95], rest: 2.75, size: 130, tone: "paper" },
  { home: [0.1, 0.74], small: null, rest: -0.5, size: 136, tone: "paper" },
  { home: [0.9, 0.76], small: [0.84, 0.96], rest: -2.5, size: 122, tone: "gold" },
];

/** Planes drift around the page, dodge the pointer and race in a circle while a message is being read. */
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
    let w = 0, h = 0, frame = 0, mx = -999, my = -999;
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
    };
    const step = (t: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      const racing = moodRef.current === "working" && !calm;
      planes.forEach((p, i) => {
        const at = spot(p);
        if (!racing && (!at || (w < COMPACT && moodRef.current !== "idle"))) return;
        let tx: number, ty: number;
        if (racing) {
          const a = t / 620 + (i * Math.PI) / 2;
          tx = w / 2 + Math.cos(a) * Math.min(w * 0.38, 330);
          ty = h * 0.46 + Math.sin(a) * Math.min(h * 0.3, 235);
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
          ctx!.fillRect(Math.round(a / TILE) * TILE + 4, Math.round(b / TILE) * TILE + 4, 3, 3);
        }
        ctx!.globalAlpha = 1;
        drawPlane(ctx!, { x: p.x, y: p.y, angle: p.angle, size: p.size * (w < 700 ? 0.6 : w < COMPACT ? 0.8 : 1), tile: TILE, tone: p.tone, font });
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
