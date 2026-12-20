/** The bot's faces, drawn as small pixel bitmaps on its 24 by 14 screen. */
export const COLS = 24, ROWS = 14;
type Bitmap = string[];
type Pose = "rest" | "wave" | "up" | "chin" | "shrug";
export interface Face { left?: Bitmap; right?: Bitmap; mouth?: Bitmap; icon?: Bitmap; pose: Pose; blinks?: boolean; looks?: boolean }

const flip = (b: Bitmap) => b.map((row) => [...row].reverse().join(""));
const pair = (b: Bitmap) => ({ left: b, right: flip(b) });

const OPEN = [".##.", "####", "####", "####", "####", ".##."];
const WIDE = [".####.", "######", "##..##", "##..##", "######", ".####."];
const ARCH = ["..##..", ".####.", "##..##", "##..##"];
const SHUT = ["##..##", ".####."];
const LINE = ["#####", "#####"];
const HALF = ["######", "######", ".####."];
const SQUEEZE = ["##...", ".##..", "..##.", "...##", "..##.", ".##..", "##..."];
const ANGRY = ["##....", "####..", "######", ".#####", "..###."];
const CROSS = ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"];
const HEART = [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."];
const STAR = ["...#...", "..###..", "#######", ".#####.", ".##.##.", ".#...#."];
const RAISED = [".####.", "......", "..##..", ".####.", ".####.", "..##.."];

const SMILE = ["#......#", ".######."];
const GRIN = ["##########", ".########.", "..######.."];
const FLAT = ["######"];
const SMIRK = ["......#", "######."];
const OH = [".###.", "#...#", "#...#", ".###."];
const FROWN = [".######.", "#......#"];
const WOBBLE = [".##..##.", "#..##..#"];

const HII = ["#...#.###.###.#", "#...#..#...#..#", "#...#..#...#..#", "#####..#...#..#", "#...#..#...#..#", "#...#..#...#...", "#...#.###.###.#"];
const CALENDAR = ["..#.....#..", "###########", "###########", "#.........#", "#.##.##.#.#", "#.........#", "#.##.##.#.#", "#.........#", "###########"];
const RUPEE = ["#########", "....##...", ".....##..", "#########", ".....##..", "....##...", "#####....", "..##.....", "...##....", "....##..."];
const SHADES = ["..................", "##################", "########..########", "#######....#######", ".#####......#####."];

export const FACES = {
  idle: { ...pair(OPEN), mouth: SMILE, pose: "rest", blinks: true, looks: true },
  hii: { icon: HII, pose: "wave" },
  greet: { ...pair(ARCH), mouth: GRIN, pose: "wave" },
  watch: { ...pair(WIDE), mouth: OH, pose: "shrug" },
  read: { ...pair(OPEN), mouth: FLAT, pose: "chin" },
  date: { icon: CALENDAR, pose: "chin" },
  budget: { icon: RUPEE, pose: "chin" },
  write: { ...pair(HALF), mouth: SMIRK, pose: "chin" },
  done: { ...pair(SQUEEZE), mouth: GRIN, pose: "up" },
  happy: { ...pair(ARCH), mouth: SMILE, pose: "rest" },
  doubt: { left: HALF, right: RAISED, mouth: FLAT, pose: "chin" },
  listen: { ...pair(WIDE), mouth: SMILE, pose: "rest", blinks: true },
  sad: { left: flip(ANGRY), right: ANGRY, mouth: FROWN, pose: "shrug" },
  angry: { left: ANGRY, right: flip(ANGRY), mouth: FROWN, pose: "up" },
  love: { ...pair(HEART), mouth: SMILE, pose: "up" },
  star: { ...pair(STAR), mouth: GRIN, pose: "up" },
  wink: { left: OPEN, right: LINE, mouth: SMIRK, pose: "wave" },
  dizzy: { ...pair(CROSS), mouth: WOBBLE, pose: "shrug" },
  cool: { icon: SHADES, mouth: SMIRK, pose: "rest" },
  sleep: { ...pair(SHUT), mouth: ["###", "###"], pose: "rest" },
} satisfies Record<string, Face>;
export type FaceName = keyof typeof FACES;

/** Writes the lit pixels of a face into `out`. `dx` and `dy` move the eyes; `blink` shuts them. */
export function plot(out: Float32Array, face: Face, dx: number, dy: number, blink: boolean, talk: number) {
  out.fill(0);
  const put = (b: Bitmap, cx: number, cy: number) => {
    const x0 = Math.round(cx - b[0].length / 2), y0 = Math.round(cy - b.length / 2);
    b.forEach((row, j) => [...row].forEach((c, i) => {
      const x = x0 + i, y = y0 + j;
      if (c === "#" && x >= 0 && x < COLS && y >= 0 && y < ROWS) out[y * COLS + x] = 1;
    }));
  };
  if (face.icon) put(face.icon, 12 + dx, (face.mouth ? 5 : 7) + dy);
  if (face.left) put(blink ? LINE : face.left, 6.5 + dx, 5 + dy);
  if (face.right) put(blink ? LINE : face.right, 17.5 + dx, 5 + dy);
  if (face.mouth) put(talk > 0.5 ? OH : face.mouth, 12 + dx * 0.6, 11.4 + dy * 0.5);
}
