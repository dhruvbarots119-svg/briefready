/** Draws a paper plane as a mosaic of letter tiles. Shared by the sky, the name badge and the pointer. */

type Pt = [number, number];
// Local space: the nose is at (1, 0). Two wings and the dark fold between them.
const LEFT: Pt[] = [[1, 0], [-0.85, -0.78], [-0.5, -0.12]];
const FOLD: Pt[] = [[1, 0], [-0.5, -0.12], [-0.72, 0.16]];
const RIGHT: Pt[] = [[1, 0], [-0.72, 0.16], [-0.62, 0.8]];
const OUTLINE: Pt[] = [[1, 0], [-0.85, -0.78], [-0.5, -0.12], [-0.72, 0.16], [-0.62, 0.8]];
const LETTERS = "whenhowmuchwhowhat?";

export const TONES = {
  gold: { left: "#ffd257", right: "#f2b81f", fold: "#141414", ink: "#6b4e00" },
  paper: { left: "#e9e9e9", right: "#cfcfcf", fold: "#141414", ink: "#5f5f5f" },
  white: { left: "#ffffff", right: "#f1f1f1", fold: "#141414", ink: "#8a8a8a" },
};
export type Tone = keyof typeof TONES;

export const letterAt = (i: number, j: number) => LETTERS[(((i * 7 + j * 13) % LETTERS.length) + LETTERS.length) % LETTERS.length];

function inside(x: number, y: number, poly: Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

/** Turning past vertical rolls the plane over its long axis instead of flipping it. */
const roll = (a: number) => {
  const c = Math.cos(a) * 3;
  return Math.abs(c) < 0.35 ? (c < 0 ? -0.35 : 0.35) : Math.max(-1, Math.min(1, c));
};

export interface PlaneOptions { x: number; y: number; angle: number; size: number; tile: number; tone: Tone; font: string; outline?: number; free?: boolean }

export function drawPlane(ctx: CanvasRenderingContext2D, o: PlaneOptions) {
  const { x, y, angle, size, tile: s } = o;
  const cos = Math.cos(angle), sin = Math.sin(angle), flip = roll(angle), tone = TONES[o.tone];
  // The sky's planes sit on the page grid; the pointer carries its own grid so it moves smoothly.
  const ox = o.free ? x : Math.round(x / s) * s, oy = o.free ? y : Math.round(y / s) * s;
  const n = Math.ceil(size / s) + 1, gi = Math.round(ox / s), gj = Math.round(oy / s);

  if (o.outline) {
    ctx.beginPath();
    OUTLINE.forEach(([u, v], i) => {
      const a = u * size, b = v * size * flip;
      ctx[i ? "lineTo" : "moveTo"](x + a * cos - b * sin, y + a * sin + b * cos);
    });
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = o.outline * 2 + 3;
    ctx.stroke();
    ctx.strokeStyle = "#141414";
    ctx.lineWidth = o.outline * 2;
    ctx.stroke();
    ctx.fillStyle = tone.right;
    ctx.fill();
  }
  ctx.font = `500 ${Math.max(5, s * 0.82)}px ${o.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const px = ox + i * s, py = oy + j * s, dx = px + s / 2 - x, dy = py + s / 2 - y;
    const u = (dx * cos + dy * sin) / size, v = (-dx * sin + dy * cos) / size / flip;
    const part = inside(u, v, FOLD) ? "fold" : inside(u, v, LEFT) ? "left" : inside(u, v, RIGHT) ? "right" : null;
    if (!part) continue;
    ctx.fillStyle = tone[part];
    ctx.fillRect(px + 0.4, py + 0.4, s - 0.8, s - 0.8);
    ctx.fillStyle = part === "fold" ? "#8f8f8f" : tone.ink;
    ctx.fillText(o.free ? letterAt(i, j) : letterAt(gi + i, gj + j), px + s / 2, py + s / 2 + 0.5);
  }
}

/** Shortest turn from one angle towards another. */
export const turn = (from: number, to: number, rate: number) => {
  const a = from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * rate;
  return Math.atan2(Math.sin(a), Math.cos(a));
};

export const cellFont = () => `${getComputedStyle(document.documentElement).getPropertyValue("--font-cells") || "monospace"}, monospace`;

/** Size a canvas for the screen's pixel density and return its context in CSS pixels. */
export function fit(canvas: HTMLCanvasElement, w: number, h: number) {
  const d = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(h * d);
  const ctx = canvas.getContext("2d");
  ctx?.setTransform(d, 0, 0, d, 0, 0);
  return ctx;
}

export const calmMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
