"use client";

import { useEffect, useRef } from "react";
import { isDark, watchTheme } from "./theme";
import { calmMotion, cellFont, fit, letterAt } from "./plane";

const NAME = "BriefReady";
const CW = 6, CH = 7.5;
const LAP = 5600;

/** Steady pseudo-random number from 0 to 1 for a cell. */
const chance = (i: number, j: number, lap: number) => {
  const n = Math.sin(i * 127.1 + j * 311.7 + lap * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/**
 * The name in solid, crisp letters so it reads at a glance, with typed characters set inside them.
 * A yellow ripple passes through, reshuffles the characters and shakes a few tiles loose.
 */
export function Wordmark({ size }: { size: "large" | "medium" | "small" }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const cells = cellFont(), family = getComputedStyle(document.body).fontFamily, calm = calmMotion();
    const mask = document.createElement("canvas");
    let ctx: CanvasRenderingContext2D | null | undefined, W = 0, H = 0, size = 0, frame = 0, last = 0, gone = false;

    const setup = () => {
      W = el.clientWidth;
      H = el.clientHeight;
      ctx = fit(el, W, H);
      mask.width = el.width;
      mask.height = el.height;
      const m = mask.getContext("2d");
      if (!m || !W) return;
      m.scale(el.width / W, el.height / H);
      m.font = `700 100px ${family}`;
      size = (100 * (W - 20)) / m.measureText(NAME).width;
      m.font = `700 ${size}px ${family}`;
      m.textAlign = "center";
      m.fillText(NAME, W / 2, H * 0.5 + size * 0.28);
    };

    const draw = (t: number) => {
      if (!ctx || !W) return;
      const cols = Math.ceil(W / CW), rows = Math.ceil(H / CH), lap = Math.floor(t / LAP);
      const night = isDark(), body = night ? "#f4f4f4" : "#0a0a0a";
      const front = calm ? -99 : ((t % LAP) / LAP) * (cols + 70) - 12;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = body;
      ctx.fillRect(0, 0, W, H);
      ctx.font = `600 6.5px ${cells}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const loose: [number, number, string][] = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x = i * CW, y = j * CH, gap = front - i - j * 0.7, lit = Math.abs(gap) < 4.5;
        const char = letterAt(i + (gap > 0 ? lap + 1 : lap) * 5 + (lit ? Math.floor(t / 80) : 0), j);
        if (lit) {
          ctx.fillStyle = "#ffd257";
          ctx.fillRect(x, y, CW + 0.5, CH + 0.5);
          if (chance(i, j, lap) > 0.86) loose.push([x, y, char]);
        }
        ctx.fillStyle = lit ? "#0a0a0a" : night ? "rgb(0 0 0 / 0.5)" : "rgb(255 255 255 / 0.5)";
        ctx.fillText(char, x + CW / 2, y + CH / 2);
      }
      // Keep only what falls inside the letters.
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(mask, 0, 0, W, H);
      // A fine outline keeps the yellow letters as readable as the black ones.
      ctx.globalCompositeOperation = "source-over";
      ctx.font = `700 ${size}px ${family}`;
      ctx.textBaseline = "alphabetic";
      ctx.strokeStyle = body;
      ctx.lineJoin = "round";
      ctx.lineWidth = 1.25;
      ctx.strokeText(NAME, W / 2, H * 0.5 + size * 0.28);
      ctx.font = `600 6.5px ${cells}`;
      ctx.textBaseline = "middle";
      // Loose tiles sit behind the letters, so they never cover them.
      ctx.globalCompositeOperation = "destination-over";
      for (const [x, y, char] of loose) {
        ctx.fillStyle = "#0a0a0a";
        ctx.fillText(char, x + CW / 2, y + CH / 2);
        ctx.fillStyle = "#ffd257";
        ctx.fillRect(x, y, CW, CH);
      }
      ctx.globalCompositeOperation = "source-over";
    };

    const loop = (t: number) => {
      if (t - last > 40) { last = t; draw(t); }
      frame = requestAnimationFrame(loop);
    };
    const resized = new ResizeObserver(() => {
      if (el.clientWidth !== W) { setup(); draw(last); }
    });
    const start = () => {
      if (gone) return;
      setup();
      draw(0);
      resized.observe(el);
      if (!calm) frame = requestAnimationFrame(loop);
    };
    const unwatch = watchTheme(() => draw(last));
    document.fonts.load(`700 80px ${family}`).then(start, start);
    return () => { gone = true; cancelAnimationFrame(frame); resized.disconnect(); unwatch(); };
  }, []);

  return (
    <p className={`mx-auto w-full transition-[max-width] duration-500 ease-settle ${{ large: "max-w-[44rem]", medium: "max-w-[26rem]", small: "max-w-[15rem] sm:max-w-[18rem]" }[size]}`}>
      <span className="sr-only">{NAME}</span>
      <canvas ref={canvas} aria-hidden="true" className="block aspect-[416/96] w-full" />
    </p>
  );
}
