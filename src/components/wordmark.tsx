"use client";

import { useEffect, useRef } from "react";
import { calmMotion, cellFont, fit, letterAt } from "./plane";

const W = 264, H = 56, SIZE = 50;
const CW = 3.5, CH = 4.5;
const COLS = Math.floor(W / CW), ROWS = Math.floor(H / CH);
const LAP = 5200;

/** Draws the name in the site's own typeface, then keeps the cells that the letters cover. */
function trace(family: string) {
  const el = document.createElement("canvas");
  const scale = 2;
  el.width = W * scale;
  el.height = H * scale;
  const ctx = el.getContext("2d", { willReadFrequently: true });
  const cells: [number, number][] = [];
  if (!ctx) return cells;
  ctx.scale(scale, scale);
  ctx.font = `700 ${SIZE}px ${family}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("BriefReady", W / 2, 41, W - 4);
  const { data } = ctx.getImageData(0, 0, el.width, el.height);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    let sum = 0, n = 0;
    for (let y = Math.floor(j * CH * scale); y < (j + 1) * CH * scale; y++)
      for (let x = Math.floor(i * CW * scale); x < (i + 1) * CW * scale; x++) { sum += data[(y * el.width + x) * 4 + 3] ?? 0; n++; }
    if (sum / n > 115) cells.push([i, j]);
  }
  return cells;
}

/** The name as ASCII art. A yellow ripple passes through and reshuffles the characters. */
export function Wordmark() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el && fit(el, W, H);
    if (!ctx) return;
    const font = cellFont(), family = getComputedStyle(document.body).fontFamily;
    let frame = 0, last = 0, gone = false, cells: [number, number][] = [];
    const draw = (t: number) => {
      ctx.clearRect(0, 0, W, H);
      ctx.font = `700 5.75px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const front = ((t % LAP) / LAP) * (COLS + 60) - 14, lap = Math.floor(t / LAP);
      for (const [i, j] of cells) {
        const x = i * CW, y = j * CH, gap = front - i - j * 0.8, lit = Math.abs(gap) < 4;
        if (lit) {
          ctx.fillStyle = "#ffd257";
          ctx.fillRect(x, y, CW, CH);
        }
        ctx.fillStyle = "#0a0a0a";
        const char = letterAt(i + (gap > 0 ? lap + 1 : lap) * 5 + (lit ? Math.floor(t / 70) : 0), j).toUpperCase();
        ctx.fillText(char, x + CW / 2, y + CH / 2 + 0.2);
      }
    };
    const loop = (t: number) => {
      if (t - last > 40) { last = t; draw(t); }
      frame = requestAnimationFrame(loop);
    };
    const start = () => {
      if (gone) return;
      cells = trace(family);
      if (calmMotion()) draw(0);
      else frame = requestAnimationFrame(loop);
    };
    document.fonts.load(`700 ${SIZE}px ${family}`).then(start, start);
    return () => { gone = true; cancelAnimationFrame(frame); };
  }, []);

  return (
    <p className="mx-auto w-fit">
      <span className="sr-only">BriefReady</span>
      <canvas ref={canvas} aria-hidden="true" style={{ width: W, height: H }} className="block" />
    </p>
  );
}
