"use client";

import { useEffect, useRef } from "react";
import { calmMotion, cellFont, drawPlane, fit, letterAt } from "./plane";

const TILE = 11, H = 88, SOLID = 112; // SOLID is half the width kept whole behind the name.
const noise = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };

/** The name on yellow letter tiles. Every few seconds a ripple runs outwards and a plane crosses. */
export function NameBadge() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const font = cellFont(), calm = calmMotion();
    let w = 0, frame = 0, last = 0;
    let ctx: CanvasRenderingContext2D | null = null;
    const draw = (t: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, w, H);
      const mid = w / 2, half = mid - 8, beat = (t % 4600) / 4600;
      const front = beat * (half + 160) - 40; // Where the ripple is, in pixels from the centre.
      const cols = Math.ceil(mid / TILE), rows = H / TILE;
      for (let i = -cols; i < cols; i++) for (let j = 0; j < rows; j++) {
        const cx = (i + 0.5) * TILE, away = Math.abs(cx), edge = j === 0 || j === rows - 1;
        const fade = Math.max(0, (away - SOLID) / Math.max(1, half - SOLID));
        const ripple = Math.exp(-(((away - front) / 34) ** 2));
        const keep = (edge ? (away < SOLID ? 0.86 : 0.55) : 1) - fade * (edge ? 0.6 : 1.05) + ripple * 0.5 + 0.06 * Math.sin(t / 700 + i * 0.8 + j);
        if (noise(i, j) > keep) continue;
        const lift = ripple * 4 * (j < rows / 2 ? -1 : 1) * Math.min(1, fade * 3);
        const x = mid + i * TILE, y = j * TILE + lift;
        ctx.fillStyle = ripple > 0.55 ? "#141414" : noise(j, i) > 0.72 ? "#f9c53a" : "#ffd257";
        // Keep the tiles behind the name yellow so it always reads clearly.
        if (away < SOLID - 10 && !edge) ctx.fillStyle = ripple > 0.4 ? "#ffe9a8" : noise(j, i) > 0.72 ? "#fccb48" : "#ffd257";
        ctx.fillRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
        if (away < SOLID - 10 && !edge && j > 1 && j < rows - 2) continue;
        ctx.fillStyle = ripple > 0.55 && (away >= SOLID - 10 || edge) ? "#ffd257" : "#8a6500";
        ctx.font = `500 9px ${font}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(letterAt(i, j), x + TILE / 2, y + TILE / 2 + 0.5);
      }
      if (calm) return;
      const pass = (t % 9200) / 9200;
      if (pass > 0.5) {
        const k = (pass - 0.5) * 2, x = -40 + k * (w + 80), y = H / 2 + Math.sin(k * Math.PI * 2) * 13;
        drawPlane(ctx, { x, y, angle: Math.cos(k * Math.PI * 2) * 0.28, size: 27, tile: 5.5, tone: "white", font, outline: 1, free: true });
      }
    };
    const size = () => {
      w = el.clientWidth;
      ctx = fit(el, w, H);
      draw(0);
    };
    const loop = (t: number) => {
      if (t - last > 32) { last = t; draw(t); }
      frame = requestAnimationFrame(loop);
    };
    const watch = new ResizeObserver(size);
    watch.observe(el);
    if (!calm) frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); };
  }, []);

  return (
    <div className="relative mx-auto flex h-[88px] w-full max-w-2xl items-center justify-center">
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <p className="relative text-[2rem] leading-none font-bold tracking-[-0.045em]">BriefReady</p>
    </div>
  );
}
