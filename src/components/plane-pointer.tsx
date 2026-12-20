"use client";

import { useEffect, useRef } from "react";
import { calmMotion, cellFont, drawPlane, fit, letterAt, turn } from "./plane";

const REST = -2.25; // Points up and to the left, like the arrow it replaces.
const SIZE = 30;
const TILE = 5;
interface Bit { x: number; y: number; vx: number; vy: number; life: number; char: string; gold: boolean }

/** The mouse pointer as a small letter plane. Its nose is the exact point that clicks. */
export function PlanePointer() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el || calmMotion() || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const root = document.documentElement, font = cellFont();
    let ctx = fit(el, innerWidth, innerHeight);
    let x = 0, y = 0, lastX = 0, lastY = 0, angle = REST, heading = REST, speed = 0, press = 0, size = SIZE, travelled = 0;
    let shown = false, down = false, frame = 0, over: "page" | "link" | "text" = "page";
    let bits: Bit[] = [];

    const spray = (n: number, force: number) => {
      for (let i = 0; i < n; i++) {
        const a = force ? (i / n) * Math.PI * 2 : angle + Math.PI + (Math.random() - 0.5) * 0.7;
        const back = force ? 0 : size * 1.6, v = force ? force * (0.7 + Math.random() * 0.6) : 0.35;
        bits.push({ x: x - Math.cos(angle) * back, y: y - Math.sin(angle) * back, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, char: letterAt(Math.floor(Math.random() * 99), i), gold: Math.random() < 0.6 });
      }
      bits = bits.slice(-70);
    };
    const draw = () => {
      frame = 0;
      if (!ctx) return;
      const dx = x - lastX, dy = y - lastY, moved = Math.hypot(dx, dy);
      lastX = x;
      lastY = y;
      speed += (moved - speed) * 0.25;
      if (moved > 2.5) heading = Math.atan2(dy, dx);
      angle = turn(angle, speed > 2.2 && over !== "text" ? heading : REST, speed > 2.2 ? 0.2 : 0.11);
      press += ((down ? 1 : 0) - press) * 0.35;
      size += ((over === "text" ? 17 : over === "link" ? 35 : SIZE) - size) * 0.2;
      travelled += moved;
      if (travelled > 26) { travelled = 0; if (speed > 3) spray(1, 0); }

      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const b of bits) {
        b.x += b.vx;
        b.y += b.vy;
        b.vx *= 0.94;
        b.vy *= 0.94;
        b.life -= 0.026;
        if (b.life <= 0) continue;
        ctx.globalAlpha = Math.min(1, b.life * 1.6);
        ctx.fillStyle = b.gold ? "#ffd257" : "#141414";
        ctx.fillRect(b.x - 5, b.y - 5, 10, 10);
        ctx.fillStyle = b.gold ? "#5e4500" : "#ffd257";
        ctx.font = `500 8px ${font}`;
        ctx.fillText(b.char, b.x, b.y + 0.5);
      }
      ctx.globalAlpha = 1;
      bits = bits.filter((b) => b.life > 0);
      if (shown) {
        const s = size * (1 - press * 0.16);
        // Beside a text cursor the plane parks below and to the right, out of the way of the words.
        const park = over === "text" ? 12 : 0, nx = x + park, ny = y + park;
        drawPlane(ctx, { x: nx - Math.cos(angle) * s, y: ny - Math.sin(angle) * s, angle, size: s, tile: TILE, tone: over === "link" ? "white" : "gold", font, outline: 1.4, free: true });
      }
      const settling = speed > 0.05 || bits.length || press > 0.01 || Math.abs(angle - REST) > 0.01;
      if (settling) wake();
    };
    const wake = () => { if (!frame) frame = requestAnimationFrame(draw); };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      x = e.clientX;
      y = e.clientY;
      if (!shown) {
        // Hide the arrow only once the plane is really there to replace it.
        shown = true;
        lastX = x;
        lastY = y;
        root.classList.add("plane-pointer");
      }
      const t = e.target instanceof Element ? e.target : null;
      over = t?.closest("textarea") ? "text" : t?.closest("button, a, summary, label") ? "link" : "page";
      wake();
    };
    const onDown = (e: PointerEvent) => { if (e.pointerType !== "touch") { down = true; spray(10, 2.6); wake(); } };
    const onUp = () => { down = false; wake(); };
    const onLeave = () => { shown = false; root.classList.remove("plane-pointer"); wake(); };
    const onSize = () => { ctx = fit(el, innerWidth, innerHeight); wake(); };

    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("pointerdown", onDown, { passive: true });
    addEventListener("pointerup", onUp, { passive: true });
    addEventListener("pointercancel", onUp, { passive: true });
    addEventListener("resize", onSize);
    root.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      root.classList.remove("plane-pointer");
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
      removeEventListener("resize", onSize);
      root.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 size-full" />;
}
