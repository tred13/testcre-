// Unified Ricks Clips / Brain Snack v4.0 2D cartoon cast & FX renderer (Canvas2D).
// Authentic @RicksClips3000 proportions (3.5 HH adult height, 0.94 H/W bean head, tapered plum ink),
// bright porcelain faces (#fcfdfe) with soft outer crescent shadow, cylindrical bean torso + inner rim light,
// articulated elbow arm gestures (hip/point/raise/think/hold), 30fps on-ones acting, and comic steam/dust FX.
export const INK = "#1f1526";
/** Signature @RicksClips3000 bright porcelain-white character fill with outer cool crescent shadow. */
export const SKIN = "#fcfdfe";
export const WARM_SKIN = "#ffe2c2";
const WHITE = "#ffffff";
const MOUTH = "#5a1e28";
const TONGUE = "#e86e78";
type C3 = [number, number, number];
const SH_SKIN: C3 = [0.87, 0.88, 0.95];
const SH_CLOTH: C3 = [0.58, 0.60, 0.70];
const SH_FELT: C3 = [0.56, 0.58, 0.68];

export type Build = "adult" | "stout" | "kid";
export type Outfit = {
  jacket: string;
  pants: string;
  boots: string;
  hat?: string | null;
  belt?: string | null;
  buttons?: string;
  rifle?: boolean;
  sash?: string;
  sword?: boolean;
  moustache?: string;
  skin?: string;
  head?: number;
  cap?: string;
  /** two-tone vertical stripes for caps/flat caps (railway, dock worker) */
  stripes?: string;
  hair?: string;
  dress?: string;
  vest?: string;
  build?: Build;
  glasses?: "round" | "aviators" | "shades" | null;
  tie?: string;
  overalls?: string;
  torsoMode?: "capsule" | "robe";
  pocketWatch?: boolean;
  /** long jacket lapels down the chest, as on the film's tycoon and conductors */
  lapels?: boolean | string;
  collar?: boolean | string;
  waistBelt?: string | boolean;
  pantsTop?: number;
  stubble?: boolean | string;
  blush?: boolean;
};
export type P2 = [number, number];

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const mul = (c: string, m: C3) => {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number, k: number) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255, m[0])}${ch((n >> 8) & 255, m[1])}${ch(n & 255, m[2])}`;
};
export const shade = (c: string, k: number) => mul(c, [k, k, k]);
export const mix = (a: string, b: string, t: number) => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};
const rnd = (seed: number, k: number) => {
  const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const rotPts = (pts: P2[], a: number, cx: number, cy: number): P2[] =>
  pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
const rotAbout = (q: P2, a: number, c: P2): P2 => rotPts([q], a, c[0], c[1])[0];
const lerp2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const curve = (a: P2, k: P2, b: P2, n = 10): P2[] => {
  const c: P2 = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2], out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
};

export const RIFLEMAN: Outfit = { jacket: "#357650", pants: "#3d4440", boots: INK, hat: "shako", belt: "#f1efe6", buttons: "#d9dde0", rifle: true };
export const OFFICER: Outfit = { ...RIFLEMAN, hat: "shako_tall", buttons: "#e8c45a", sash: "#c0353a", sword: true, moustache: "#4a3020", rifle: false, belt: null, build: "stout" };
export const KID: Outfit = { jacket: "#f08a2c", pants: "#3b5b9a", boots: "#f4f1ea", hat: "cap", cap: "#e2453c", build: "kid" };
export const PARENT: Outfit = { jacket: "#7b5ac9", pants: "#3b3f52", boots: "#5a3b2a", hat: "hair", hair: "#5a3b2a" };
export const SKINS = [SKIN, "#f5c9a0", "#ecd0b6", "#c99067"];

export const soldier = (v = 0, extra: Partial<Outfit> = {}): Outfit => {
  const o: Outfit = { ...RIFLEMAN, skin: SKINS[v % 4] };
  if (v % 4 === 1) o.moustache = "#4a3426";
  if (v % 4 === 3) o.moustache = "#2a201a";
  return { ...o, ...extra };
};

export const townsfolk = (v = 0): Outfit => {
  const coats = ["#3f6fb5", "#8c3b4a", "#5d7a3a", "#b5653f", "#2f5f6a", "#7b5ac9"];
  const o: Outfit = { jacket: coats[v % 6], pants: "#3b3f52", boots: "#4a3426", skin: SKINS[v % 4] };
  return v % 2 ? { ...o, hat: "bonnet", dress: ["#d9a441", "#c25a7a", "#5a8fc2"][v % 3] } : { ...o, hat: "tophat" };
};

export class Pen {
  g: CanvasRenderingContext2D;
  ol = 12;
  /** [angle, cx, cy] rotation about (cx, cy), optional post-translation [.., dx, dy] */
  rot: number[] | null = null;
  /** Elastic squash/stretch & rubber-hose spine curvature applied around pivot (ox, oy). */
  xform: { sx: number; sy: number; ox: number; oy: number; bow?: number; by?: number } | null = null;
  constructor(g: CanvasRenderingContext2D) { this.g = g; }
  P(x: number, y: number): P2 {
    let px = x, py = y;
    if (this.rot) {
      const r = this.rot, a = r[0], cx = r[1], cy = r[2], dx = r.length > 3 ? r[3] : 0, dy = r.length > 4 ? r[4] : 0, c = Math.cos(a), s = Math.sin(a);
      px = cx + (x - cx) * c - (y - cy) * s + dx;
      py = cy + (x - cx) * s + (y - cy) * c + dy;
    }
    if (this.xform) {
      const xf = this.xform;
      const rx = xf.ox + (px - xf.ox) * xf.sx;
      const ry = xf.oy + (py - xf.oy) * xf.sy;
      if (xf.bow) {
        const t = Math.max(0, Math.min(1, (xf.oy - ry) / Math.max(1, xf.by ?? 420)));
        return [rx + xf.bow * Math.sin(t * Math.PI * 0.72) * 38, ry];
      }
      return [rx, ry];
    }
    return [px, py];
  }
  path(pts: P2[], close: boolean) {
    const g = this.g;
    g.beginPath();
    pts.forEach((p, i) => { const [x, y] = this.P(p[0], p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (close) g.closePath();
  }
  poly(pts: P2[], fill: string | null, ol?: number) {
    const g = this.g, w = ol ?? this.ol;
    this.path(pts, true);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (w) { g.lineWidth = w; g.strokeStyle = INK; g.lineJoin = "round"; g.stroke(); }
  }
  ell(cx: number, cy: number, rx: number, ry: number, fill: string | null, ol?: number, a0 = 0, a1 = 360, rot = 0) {
    this.poly(ellPts(cx, cy, rx, ry, a0, a1, rot), fill, ol);
  }
  line(pts: P2[], fill: string, w: number, ink = true) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    if (ink) { this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * this.ol * 0.9; g.stroke(); }
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  stroke(pts: P2[], w: number, fill = INK) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, fill = INK) {
    const pts: P2[] = [];
    for (let i = 0; i <= 24; i++) pts.push([cx + rx * Math.cos(rad(a0 + ((a1 - a0) * i) / 24)), cy + ry * Math.sin(rad(a0 + ((a1 - a0) * i) / 24))]);
    this.stroke(pts, w, fill);
  }
  dot(cx: number, cy: number, r: number, fill = INK) {
    const [x, y] = this.P(cx, cy);
    this.g.beginPath(); this.g.arc(x, y, r, 0, Math.PI * 2); this.g.fillStyle = fill; this.g.fill();
  }
  clip(pts: P2[], fn: () => void) { const g = this.g; g.save(); this.path(pts, true); g.clip(); fn(); g.restore(); }
  shadedFill(pts: P2[], base: string, shadow: string, light: number, R: number, shift = 0.42, r0 = 0.35, r1 = 1.42) {
    const g = this.g, n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const [gx, gy] = this.P(cx + Math.cos(light) * shift * R, cy + Math.sin(light) * shift * R);
    const hi = mix(base, WHITE, 0.45);
    const mid = mix(base, shadow, 0.42);
    const gr = g.createRadialGradient(gx, gy, r0 * 0.1 * R, gx, gy, r1 * R);
    gr.addColorStop(0, hi);
    gr.addColorStop(0.5, base);
    gr.addColorStop(0.78, mid);
    gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  gradFill(pts: P2[], base: string, shadow: string, light: number, flat = 0.28) {
    const g = this.g, dx = Math.cos(light), dy = Math.sin(light), n = pts.length;
    let cx = 0, cy = 0, lo = Infinity, hi = -Infinity;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; const d = x * dx + y * dy; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const dc = cx * dx + cy * dy;
    const [ax, ay] = this.P(cx + dx * (hi - dc), cy + dy * (hi - dc)), [bx, by] = this.P(cx + dx * (lo - dc), cy + dy * (lo - dc));
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, mix(base, WHITE, 0.26));
    gr.addColorStop(flat, base);
    gr.addColorStop(0.76, mix(base, shadow, 0.45));
    gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  inkRing(pts: P2[], w0: number, thick: number, k = 0.14, col = INK) {
    const n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const out: P2[] = [], inn: P2[] = [];
    pts.forEach((q, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      let nx = b[1] - a[1], ny = a[0] - b[0];
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const h = 0.5 * w0 * (1 + k * Math.cos(Math.atan2(q[1] - cy, q[0] - cx) - thick));
      out.push([q[0] + nx * h, q[1] + ny * h]); inn.push([q[0] - nx * h, q[1] - ny * h]);
    });
    const g = this.g;
    const trace = (r: P2[]) => { r.forEach(([x0, y0], i) => { const [x, y] = this.P(x0, y0); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
    g.beginPath(); trace(out); trace(inn.reverse());
    g.fillStyle = col; g.fill("evenodd");
  }
  band(pts: P2[], fill: string, w: number, rim: number, cap: CanvasLineCap = "butt") {
    const g = this.g; g.lineCap = cap; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * rim; g.stroke();
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
    g.lineCap = "round";
  }
  rimLight(pts: P2[], baseCol: string, light: number, w = 5.5, mixAmt = 0.68, thresh = 0.22) {
    const n = pts.length;
    if (n < 4) return;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const dx = Math.cos(light), dy = Math.sin(light);
    const arc: P2[] = [];
    for (const q of pts) {
      const vx = q[0] - cx, vy = q[1] - cy;
      const len = Math.hypot(vx, vy) || 1;
      if ((vx * dx + vy * dy) / len > thresh) arc.push(q);
    }
    if (arc.length < 3) return;
    this.clip(pts, () => this.stroke(arc, w, mix(baseCol, WHITE, mixAmt)));
  }
}

const ellPts = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = 360, rot = 0, n = 48): P2[] => {
  const r = rad(rot), pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n), x = rx * Math.cos(a), y = ry * Math.sin(a);
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]);
  }
  return pts;
};

const rrect = (x0: number, y0: number, x1: number, y1: number, r: number, n = 8): P2[] => {
  const pts: P2[] = [];
  for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) pts.push([cx + r * Math.cos(rad(a + (90 * i) / n)), cy + r * Math.sin(rad(a + (90 * i) / n))]);
  return pts;
};

const taper = (p: Pen, a: P2, b: P2, wa: number, wb: number, col = INK) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  p.poly([[a[0] + nx * wa / 2, a[1] + ny * wa / 2], [b[0] + nx * wb / 2, b[1] + ny * wb / 2],
    [b[0] - nx * wb / 2, b[1] - ny * wb / 2], [a[0] - nx * wa / 2, a[1] - ny * wa / 2]], col, 0);
  p.dot(a[0], a[1], wa / 2, col); p.dot(b[0], b[1], wb / 2, col);
};

// ---------------- contours ----------------
export type Blob = { a: number; b: number; nTop: number; nBot: number; egg: number; asym: number; rot: number; noise: number; seed: number };

export const blobPts = (cx: number, cy: number, B: Blob, n = 72): P2[] => {
  const ph = [rnd(B.seed, 11), rnd(B.seed, 12), rnd(B.seed, 13)].map((v) => v * Math.PI * 2);
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / (s < 0 ? B.nTop : B.nBot);
    let X = Math.sign(c) * Math.abs(c) ** e;
    const Y = Math.sign(s) * Math.abs(s) ** e;
    X *= (1 + B.egg * Y) * (1 + B.asym * Math.sign(X));
    const r = 1 + B.noise * (Math.cos(2 * t + ph[0]) + 0.7 * Math.cos(3 * t + ph[1]) + 0.5 * Math.cos(4 * t + ph[2]));
    const x = B.a * X * r, y = B.b * Y * r;
    pts.push([cx + x * Math.cos(B.rot) - y * Math.sin(B.rot), cy + x * Math.sin(B.rot) + y * Math.cos(B.rot)]);
  }
  return pts;
};

export const headBlob = (seed: number, a = 118, facing = 0): Blob => ({
  a,
  // Measured across three frames of the film (the hero at 2 s and 15 s, the boss at
  // 11.5 s): face w/h 0.93, 0.89 and 1.07 — a circle within 7%, never a wide oval.
  // What makes it read as "not a ball" is the jaw: it stays wide low down and then
  // turns in quickly, so nBot is high and the chin taper is small.
  b: a * (0.94 + 0.08 * (rnd(seed, 1) - 0.5)),
  nTop: 1.75 + 0.3 * (rnd(seed, 2) - 0.5),
  nBot: 2.3 + 0.3 * (rnd(seed, 3) - 0.5),
  egg: -0.12 + 0.06 * (rnd(seed, 4) - 0.5),
  asym: (0.06 + 0.04 * rnd(seed, 5)) * (facing || (rnd(seed, 6) < 0.5 ? -1 : 1)),
  rot: rad(8 * (rnd(seed, 7) - 0.5)),
  noise: 0.008,
  seed,
});

export const thickAngle = (light: number) => Math.atan2(-Math.sin(light) + 0.8, -Math.cos(light));
const DEF_LIGHT = rad(-120);

// ---------------- faces & opt-in dialogue visemes ----------------
export type Viseme = "auto" | "closed" | "oh" | "ee" | "ah" | "wide";
export type WordTiming = { w: string; s: number; e: number };
export type Expr =
  | "neutral" | "stern" | "grin" | "laugh" | "laugh_tears" | "whistle" | "nervous" | "shock"
  | "relief" | "relief_open" | "dazed" | "pained" | "smile" | "smile_closed" | "lick"
  | "smug" | "wink" | "furious" | "bloodshot" | "tired" | "talk_o" | "talk_a"
  | "meme_grin" | "meme_fume" | "meme_shock";
type EyeK = "dot" | "small" | "lid" | "slit" | "happy" | "happyArc" | "dash" | "squeeze" | "shock" | "shockHalf" | "spiral" | "wink" | "bloodshot" | "sly" | "rage";
type MouthK = "dash" | "frown" | "smirk" | "smile" | "smileWide" | "grin" | "laugh" | "o" | "O" | "wave" | "teeth" | "teeth_grid" | "teeth_box" | "talk_a" | "lick" | "trollGrin" | "wide";

const FACE: Record<Expr, { eye: [EyeK, EyeK]; brow: [number, number]; mouth: MouthK }> = {
  neutral: { eye: ["lid", "lid"], brow: [1.6, -1.4], mouth: "frown" },
  stern: { eye: ["lid", "lid"], brow: [3.0, -2.0], mouth: "dash" },
  grin: { eye: ["dot", "dot"], brow: [-2.5, -2.5], mouth: "smileWide" },
  laugh: { eye: ["happyArc", "happyArc"], brow: [-3.5, -3.5], mouth: "laugh" },
  laugh_tears: { eye: ["happyArc", "happyArc"], brow: [-4.5, -2.5], mouth: "laugh" },
  whistle: { eye: ["dash", "dash"], brow: [-2, -3.5], mouth: "o" },
  nervous: { eye: ["small", "small"], brow: [-2.5, 2], mouth: "wave" },
  shock: { eye: ["shock", "shock"], brow: [-6, -5], mouth: "O" },
  relief: { eye: ["happyArc", "happyArc"], brow: [-2, 1], mouth: "smileWide" },
  relief_open: { eye: ["happyArc", "happyArc"], brow: [-2, 1], mouth: "grin" },
  dazed: { eye: ["spiral", "spiral"], brow: [-3, 2], mouth: "wave" },
  pained: { eye: ["lid", "lid"], brow: [-3, 2], mouth: "wave" },
  smile: { eye: ["dot", "dot"], brow: [0, -1], mouth: "smirk" },
  smile_closed: { eye: ["happyArc", "happyArc"], brow: [0, -1], mouth: "smile" },
  lick: { eye: ["dot", "dot"], brow: [0, -1], mouth: "lick" },
  smug: { eye: ["lid", "lid"], brow: [-1.5, 1.5], mouth: "smirk" },
  wink: { eye: ["dot", "wink"], brow: [-2.5, -1], mouth: "smileWide" },
  furious: { eye: ["rage", "rage"], brow: [5.5, -3.5], mouth: "frown" },
  bloodshot: { eye: ["lid", "bloodshot"], brow: [2, -3], mouth: "frown" },
  tired: { eye: ["lid", "lid"], brow: [-1, 1], mouth: "dash" },
  talk_o: { eye: ["dot", "dot"], brow: [0, -1], mouth: "o" },
  talk_a: { eye: ["dot", "dot"], brow: [-1, -2], mouth: "talk_a" },
  meme_grin: { eye: ["sly", "sly"], brow: [-3.5, -1.5], mouth: "trollGrin" },
  meme_fume: { eye: ["rage", "rage"], brow: [5, -4], mouth: "teeth_box" },
  meme_shock: { eye: ["shock", "shock"], brow: [-7, -5.5], mouth: "teeth_box" },
};

/** True when any spoken word covers tSec (with small pad); use to suppress talking blinks. */
export const isSpeakingAt = (words: WordTiming[], tSec: number, pad = 0.04): boolean =>
  words.some((w) => tSec >= w.s - pad && tSec <= w.e + pad);

/** Opt-in syllable/vowel viseme selector for direct IN-CHARACTER dialogue ONLY.
 *  Authentic Ricks Clips narrator Shorts keep mouthOpen: "auto" (static expressive face per beat)
 *  and NEVER lip-sync characters to third-person narration. */
export const mouthFromWord = (words: WordTiming[], tSec: number): Viseme => {
  const w = words.find((x) => tSec >= x.s && tSec <= x.e);
  if (!w) return "closed";
  const span = Math.max(0.05, w.e - w.s);
  const u = (tSec - w.s) / span;
  const txt = w.w.toLowerCase().replace(/[^a-z]/g, "");
  if (!txt) return "closed";
  const idx = Math.min(txt.length - 1, Math.floor(u * txt.length));
  const ch = txt[idx];
  if ("bmp".includes(ch)) return "closed";
  if ("ouqw".includes(ch)) return "oh";
  if ("eiy".includes(ch)) return "ee";
  if ("a".includes(ch)) return txt.endsWith("!") || txt.length >= 6 ? "wide" : "ah";
  return Math.floor(u * 3) % 2 === 0 ? "ah" : "ee";
};

/** Shaped 4-frame @RicksClips3000 blink envelope (0.5 -> 1 -> 1 -> 0.5) on cadence + beat trigger. */
export const blinkAt = (frame: number, period = 68, seed = 0, burstAt = -999): number => {
  const k = Math.floor(frame + seed * 17) % period;
  const p = k === 0 || k === 3 ? 0.5 : k === 1 || k === 2 ? 1 : 0;
  const bAge = frame - burstAt;
  const b = bAge >= 0 && bAge < 4 ? (bAge === 0 || bAge === 3 ? 0.5 : 1) : 0;
  return Math.max(p, b);
};

/** Pose-snap-and-freeze curve: crisp overshoot settle then solid ZERO wobble hold at 1.0. */
export const poseSnap = (u: number, settleFrac = 0.25): number => {
  const x = Math.max(0, Math.min(1, u / Math.max(0.05, settleFrac)));
  if (x >= 1) return 1;
  const k = 1.7;
  return 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2;
};

/** Damped elastic spring bounce for cartoon squash/stretch & secondary overshoot follow-through. */
export const springBounce = (dt: number, freq = 0.55, decay = 0.16, amp = 1): number =>
  dt < 0 ? 0 : amp * Math.exp(-decay * dt) * Math.sin(freq * dt);

const halfLid = (k: EyeK): EyeK => (k === "dot" || k === "small" ? "lid" : k === "lid" ? "slit" : k === "shock" ? "shockHalf" : k);
const eyeKind = (k: EyeK, lid: number): EyeK =>
  lid >= 1 && k !== "happy" && k !== "happyArc" && k !== "squeeze" && k !== "spiral" && k !== "wink" ? "dash" : lid > 0 ? halfLid(k) : k;
const lidOf = (b: boolean | number | undefined) => (b === true ? 1 : Number(b) || 0);

const eye = (p: Pen, kind: EyeK, x: number, ey: number, u: number, side: number, look: number, skin: string, lookY = 0) => {
  const lx = x + look * 2.8 * u, ly = ey + lookY * 2.4 * u, lw = 3.5 * u;
  switch (kind) {
    case "dot": p.ell(lx, ly, 4.1 * u, 5.7 * u, INK, 0); break;
    case "small": p.ell(lx, ly, 3.3 * u, 4.7 * u, INK, 0); break;
    case "lid":
      p.ell(lx, ly - 0.5 * u, 6.2 * u, 5.2 * u, INK, 0, 0, 180);
      p.stroke([[x - 7.8 * u, ey - 0.5 * u], [x + 7.8 * u, ey - 0.5 * u]], 3.2 * u);
      break;
    case "slit": p.ell(lx, ly, 6.4 * u, 2.6 * u, INK, 0, 0, 180); p.stroke([[x - 7.8 * u, ey], [x + 7.8 * u, ey]], 3.2 * u); break;
    case "sly":
      p.ell(x, ey + 0.5 * u, 8.2 * u, 4.8 * u, WHITE, 2.2 * u, 0, 360);
      p.dot(lx + 1.2 * u, ly + 0.5 * u, 2.4 * u);
      p.stroke([[x - 9.0 * u, ey - 2.2 * u], [x + 9.0 * u, ey - 1.5 * u]], 3.2 * u);
      break;
    case "rage": {
      const cg = p.g;
      const [gx, gy] = p.P(x, ey + 5 * u);
      const rg = cg.createRadialGradient(gx, gy, 0, gx, gy, 15 * u);
      rg.addColorStop(0, "rgba(235, 58, 38, 0.52)");
      rg.addColorStop(0.55, "rgba(235, 68, 42, 0.24)");
      rg.addColorStop(1, "rgba(235, 68, 42, 0)");
      cg.fillStyle = rg;
      cg.beginPath(); cg.arc(gx, gy, 15 * u, 0, Math.PI * 2); cg.fill();
      p.ell(lx, ly + u, 6.4 * u, 5.6 * u, "#d9382a", 2.0 * u);
      p.dot(lx, ly + u, 2.2 * u, "#ffe066");
      break;
    }
    case "happy": case "happyArc": case "wink":
      p.arc(x, ey + 3.2 * u, 7.2 * u, 5.4 * u, 200, 340, lw);
      break;
    case "dash": p.stroke([[x - 7.5 * u, ey], [x + 7.5 * u, ey]], 3.4 * u); break;
    case "squeeze": p.stroke([[x + 5.5 * u * side, ey - 4.5 * u], [x - 5.5 * u * side, ey], [x + 5.5 * u * side, ey + 4.5 * u]], lw); break;
    case "bloodshot":
      p.ell(x, ey, 8.0 * u, 8.0 * u, "#fff8f8", 2.2 * u);
      p.stroke([[x - 5.5 * u, ey - 2 * u], [x - 2 * u, ey - u]], 1.2 * u, "#d42f2f");
      p.stroke([[x + 3 * u, ey + 2 * u], [x + 5.5 * u, ey + 4 * u]], 1.2 * u, "#d42f2f");
      p.dot(lx, ly + 0.5 * u, 3.2 * u, "#8f1919");
      break;
    case "shock": case "shockHalf":
      p.ell(x, ey, 9.6 * u, 10.6 * u, WHITE, 2.4 * u); p.dot(lx - side * 0.8 * u, ly + 0.8 * u, 2.6 * u);
      if (kind === "shockHalf") { p.ell(x, ey, 9.6 * u, 10.6 * u, skin, 0, 180, 360); p.stroke([[x - 9.6 * u, ey], [x + 9.6 * u, ey]], 2.4 * u); }
      break;
    default: {
      const s: P2[] = [];
      for (let t = 1; t < 15; t++) s.push([x + Math.cos(t * 0.9) * t * 0.5 * u, ey + Math.sin(t * 0.9) * t * 0.5 * u]);
      p.stroke(s, 2.2 * u);
    }
  }
};

const dmouth = (p: Pen, mx: number, y: number, rx: number, ry: number, u: number, tongue = false) => {
  p.ell(mx, y, rx, ry, MOUTH, 0, 0, 180);
  p.clip([[mx - rx, y], [mx + rx, y], [mx + rx, y + 3.5 * u], [mx - rx, y + 3.5 * u]], () => p.ell(mx, y, rx, ry, WHITE, 0, 0, 180));
  if (tongue) p.ell(mx + 2 * u, y + 0.62 * ry, 0.4 * rx, 0.28 * ry, TONGUE, 0);
  p.ell(mx, y, rx, ry, null, 3 * u, 0, 180);
};

const resolveMouth = (base: MouthK, viseme?: Viseme): MouthK => {
  if (!viseme || viseme === "auto") return base;
  if (base === "trollGrin") return "trollGrin";
  const angry = base === "teeth" || base === "frown";
  if (viseme === "closed") return angry ? base : base === "smile" || base === "smileWide" ? "smile" : "dash";
  if (viseme === "oh") return "O";
  if (viseme === "ee") return angry ? "teeth" : "grin";
  if (viseme === "ah") return angry ? "wide" : "laugh";
  if (viseme === "wide") return "wide";
  return base;
};

const mouth = (p: Pen, kind: MouthK, mx: number, my: number, u: number, k = 1) => {
  const mw = 3.2 * u;
  switch (kind) {
    case "dash": p.stroke([[mx - 4.8 * u * k, my], [mx + 4.8 * u * k, my - 0.5 * u]], mw); break;
    case "frown": p.arc(mx, my + 2.5 * u, 6.5 * u * k, 3.6 * u, 200, 340, mw); break;
    case "smirk": p.arc(mx + 0.8 * u, my - 2.5 * u, 6.2 * u * k, 3.4 * u, 10, 150, mw); break;
    case "smile": p.arc(mx, my - 2.5 * u, 7.2 * u * k, 4.0 * u, 20, 160, mw); break;
    case "smileWide": p.arc(mx, my - 3.5 * u, 9.8 * u * k, 5.2 * u, 15, 165, mw); break;
    case "grin": dmouth(p, mx, my - u, 10.5 * u * k, 7.2 * u, u); break;
    case "laugh": dmouth(p, mx, my - 0.5 * u, 13.0 * u * k, 9.8 * u, u, true); break;
    case "o": p.ell(mx + 2 * u, my + 0.5 * u, 3.4 * u, 4.0 * u, MOUTH, 2.4 * u); break;
    case "talk_a": dmouth(p, mx, my - 2 * u, 7.5 * u * k, 6.0 * u, u, true); break;
    case "O": p.ell(mx, my + 1.5 * u, 8.2 * u * k, 9.8 * u, MOUTH, 2.8 * u); break;
    case "wide":
      p.ell(mx, my + 2 * u, 10.2 * u * k, 11.8 * u, MOUTH, 2.8 * u);
      p.ell(mx, my + 8.5 * u, 5.2 * u * k, 4.2 * u, TONGUE, 0);
      break;
    case "wave": { const s: P2[] = []; for (let i = 0; i <= 12; i++) s.push([mx - 7.5 * u * k + i * 1.25 * u * k, my + 1.2 * u * Math.sin(i * 1.3)]); p.stroke(s, 2.8 * u); break; }
    case "trollGrin": {
      const w = 16.5 * u * k, h = 8.8 * u;
      p.ell(mx, my - 1.5 * u, w, h, WHITE, 2.8 * u, 0, 180);
      for (const j of [-2, -1, 0, 1, 2]) {
        const tx = mx + j * 4.8 * u * k;
        p.stroke([[tx, my - 1.5 * u], [tx, my + h * 0.72]], 1.4 * u);
      }
      p.stroke([[mx - w * 0.88, my + 3.2 * u], [mx + w * 0.88, my + 3.2 * u]], 1.5 * u);
      break;
    }
    case "teeth_box": {
      const w = 11.5 * u * k, h = 5.6 * u;
      const box = rrect(mx - w, my - h, mx + w, my + h, 4.2 * u);
      p.poly(box, WHITE, 2.6 * u);
      p.clip(box, () => {
        p.stroke([[mx - w, my], [mx + w, my]], 1.4 * u);
        for (const j of [-1, 0, 1]) p.stroke([[mx + j * 4.6 * u * k, my - h], [mx + j * 4.6 * u * k, my + h]], 1.4 * u);
      });
      p.poly(box, null, 2.6 * u);
      break;
    }
    case "teeth":
      p.poly([[mx - 10 * u * k, my - 3.6 * u], [mx + 10 * u * k, my - 3.6 * u], [mx + 9 * u * k, my + 3.6 * u], [mx - 9 * u * k, my + 3.6 * u]], WHITE, 2.6 * u);
      for (const j of [-1, 0, 1]) p.stroke([[mx + j * 5 * u * k, my - 3.6 * u], [mx + j * 5 * u * k, my + 3.6 * u]], 1.4 * u);
      break;
    case "teeth_grid": {
      const rx = 12 * u * k, ry = 7 * u;
      p.ell(mx, my - u, rx, ry, WHITE, 2.8 * u);
      p.clip(ellPts(mx, my - u, rx, ry), () => {
        p.stroke([[mx - rx, my - u], [mx + rx, my - u]], 1.4 * u);
        for (const j of [-2, -1, 0, 1, 2]) {
          p.stroke([[mx + j * 4.4 * u * k, my - ry - u], [mx + j * 4.4 * u * k, my + ry]], 1.4 * u);
        }
      });
      p.ell(mx, my - u, rx, ry, null, 2.8 * u);
      break;
    }
    case "lick": p.arc(mx, my - 2.5 * u, 7 * u * k, 4.0 * u, 20, 160, mw); p.ell(mx + 5 * u * k, my + 2.5 * u, 3.2 * u, 4.2 * u, TONGUE, 2.0 * u); break;
  }
};

export const speechExpr = (frame: number, talking: boolean, rest: Expr = "neutral"): Expr => {
  if (!talking) return rest;
  const k = Math.floor(frame / 3) % 4;
  return k === 0 ? "talk_o" : k === 2 ? "talk_a" : rest;
};

const faceFront = (
  p: Pen, cx: number, cy: number, W: number, expr: Expr, facing: number, look: number, lid: number, brim: boolean,
  skin: string, moustache?: string, stout = false, glasses?: Outfit["glasses"], stubble?: boolean | string, viseme?: Viseme,
  eyeLook?: [number, number], browLift = 0
) => {
  const u = W / 100, F = FACE[expr], fx = cx + 5.5 * u * facing;
  const ex = (F.eye[0] === "shock" ? 11.2 : 11.5) * u, ey = cy - 1.5 * u;
  const lx = eyeLook ? eyeLook[0] : look;
  const ly = eyeLook ? eyeLook[1] : 0;
  for (const side of [-1, 1]) {
    const x = fx + side * ex;
    const kind = eyeKind(F.eye[(facing ? side === facing : side > 0) ? 1 : 0], lid);
    eye(p, kind, x, ey, u, side, lx, skin, ly);
    const [dI, dO] = F.brow, by = ey - (brim ? 14.5 : 17) * u - browLift * 3.8 * u;
    if (kind === "shock" || kind === "shockHalf") p.arc(x, by - 4.5 * u, 7.5 * u, 2.6 * u, 200, 340, 3.2 * u);
    else taper(p, [x - side * 6.8 * u, by + dI * u], [x + side * 6.8 * u, by + dO * u], 3.8 * u, 2.2 * u);
  }
  if (glasses === "round") {
    for (const s of [-1, 1]) {
      p.ell(fx + s * ex, ey, 9.8 * u, 9.8 * u, "rgba(215,235,255,0.16)", 2.1 * u);
      p.stroke([[fx + s * ex - 4.2 * u, ey - 4.5 * u], [fx + s * ex - 1.2 * u, ey - 6.8 * u]], 1.3 * u, WHITE);
    }
    p.stroke([[fx - 1.6 * u, ey - 1.5 * u], [fx + 1.6 * u, ey - 1.5 * u]], 2.1 * u);
  } else if (glasses === "shades") {
    for (const s of [-1, 1]) {
      const gx = fx + s * ex;
      p.poly(rrect(gx - 10 * u, ey - 6.5 * u, gx + 10 * u, ey + 6.5 * u, 3 * u), "#14161d", 2.2 * u);
      p.stroke([[gx - 5 * u, ey - 3.5 * u], [gx - 1 * u, ey + 3.5 * u]], 1.6 * u, "rgba(255,255,255,0.55)");
    }
    p.stroke([[fx - 2 * u, ey - 3.5 * u], [fx + 2 * u, ey - 3.5 * u]], 2.6 * u);
  } else if (glasses === "aviators") {
    for (const s of [-1, 1]) {
      const gx = fx + s * ex;
      const lens = [[gx - 11 * u, ey - 5.5 * u], [gx + 11 * u, ey - 5.5 * u], [gx + 9.5 * u, ey + 8.5 * u], [gx, ey + 10.5 * u], [gx - 9.5 * u, ey + 7.5 * u]] as P2[];
      p.gradFill(lens, "#f59e0b", "#2563eb", rad(-45), 0.15);
      p.poly(lens, null, 2.2 * u);
    }
    p.stroke([[fx - 3 * u, ey - 5.5 * u], [fx + 3 * u, ey - 5.5 * u]], 2.0 * u, "#d4af37");
  }
  const mx = cx + 6 * u * facing, my = cy + 16.5 * u;
  mouth(p, resolveMouth(F.mouth, viseme), mx, my, u);
  if (moustache) for (const s of [-1, 1])
    taper(p, [mx + s * 1.2 * u, cy + 9.5 * u], [mx + s * (stout ? 16 : 13) * u, cy + (stout ? 8.2 : 12.2) * u], stout ? 4.8 * u : 3.8 * u, 1.4 * u, moustache);
  if (stubble) {
    const sc = typeof stubble === "string" ? stubble : "#6a6e7c";
    for (const [dx, dy] of [[-12, 24], [-6, 27.5], [0, 28.5], [6, 27.5], [12, 24], [-8.5, 30.5], [3, 31], [8.5, 29.5]] as const) {
      p.dot(mx + dx * u, cy + dy * u, 1.05 * u, sc);
    }
  }
  if (expr === "nervous") p.ell(cx + 38 * u * (facing || 1), cy - 20 * u, 2.8 * u, 4.6 * u, "#9fd4ff", 1.8 * u);
  if (expr === "laugh_tears") {
    for (const s of [-1, 1]) {
      p.ell(fx + s * (ex + 12 * u), ey + 4.5 * u, 3.6 * u, 2.1 * u, "#8ad4ff", 1.6 * u, 0, 360, s * 22);
      p.ell(fx + s * (ex + 19 * u), ey - 1.5 * u, 2.4 * u, 1.7 * u, "#8ad4ff", 1.4 * u, 0, 360, s * -15);
    }
  }
};

const faceSide = (p: Pen, hx: number, hy: number, W: number, expr: Expr, lid: number, brim: boolean, skin: string, moustache?: string, stout = false, viseme?: Viseme) => {
  const u = W / 100, F = FACE[expr], ex = hx + 27 * u, ey = hy;
  const kind = eyeKind(F.eye[1], lid);
  eye(p, kind, ex, ey, u, 1, 0.6, skin);
  const by = ey - (brim ? 17 : 20) * u, [dI, dO] = F.brow;
  if (kind === "shock" || kind === "shockHalf") p.arc(ex, by - 6 * u, 9 * u, 3 * u, 200, 340, 4 * u);
  else taper(p, [ex + 8 * u, by + dI * u], [ex - 7 * u, by - u + dO * u], 5 * u, 2.5 * u);
  p.stroke([[hx + 44 * u, hy + 4 * u], [hx + 47.5 * u, hy + 9 * u], [hx + 43 * u, hy + 10 * u]], 3 * u);
  mouth(p, resolveMouth(F.mouth, viseme), hx + 33 * u, hy + 21 * u, u, 0.62);
  if (moustache) taper(p, [hx + 41 * u, hy + 13.5 * u], [hx + 25 * u, hy + (stout ? 11.5 : 16) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, moustache);
  if (expr === "nervous") p.ell(hx - 30 * u, hy - 24 * u, 3 * u, 5 * u, "#9fd4ff", 2 * u);
};

// ---------------- hats ----------------
const BONNET = "#e9cf8f", BONNET_BRIM = "#d6b46a";
const hatBehind = (p: Pen, o: Outfit, H: Blob, cx: number, hc: number, light: number, thick: number, ow: number, side: boolean) => {
  if (o.hat !== "bonnet") return;
  const bb = blobPts(cx - (side ? 12 : 0) * (H.a / 50), hc - 0.07 * 2 * H.b, { ...H, a: H.a * 1.17, b: H.b * 1.13, asym: 0, egg: 0.04, seed: H.seed + 3 });
  p.shadedFill(bb, BONNET, mul(BONNET, SH_CLOTH), light, H.a * 1.17);
  p.inkRing(bb, ow * 0.85, thick);
};

const hatOn = (p: Pen, o: Outfit, hp: P2[], H: Blob, cx: number, hc: number, light: number, seed: number, facing: number, side: boolean, xray = false) => {
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, crown = hc - H.b, ow = 0.85 * 5 * u;
  const a = H.rot + rad(4 * (rnd(seed, 20) - 0.5));
  const R = (pts: P2[]) => rotPts(pts, a, cx, hc);
  const sag = (yb: number, wb: number): P2[] => {
    const base: P2[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; base.push([cx + wb * (2 * t - 1), yb + 3 * u * (1 - (2 * t - 1) ** 2)]); }
    return base;
  };
  if (o.hat === "shako" || o.hat === "shako_tall") {
    const tall = o.hat === "shako_tall", yb = crown + 0.25 * HH, ht = (tall ? 0.66 : 0.56) * HH, wb = 46 * u, wt = 52 * u;
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, "#3a3d47", "#24262d", light, wt, 0.4);
    if (tall) p.clip(body, () => p.band(R([[cx - wt - 5 * u, yb - ht + 0.07 * HH], [cx + wt + 5 * u, yb - ht + 0.07 * HH]]), "#e8c45a", 0.06 * HH, 1.5 * u));
    p.poly(body, null, ow);
    const deg = (a * 180) / Math.PI;
    if (side) {
      p.poly(R([[cx + 36 * u, yb - 1 * u], [cx + 60 * u, yb + 8 * u], [cx + 34 * u, yb + 6 * u]]), "#16171b", 2.5 * u);
      const [tx, ty] = R([[cx + 24 * u, yb - ht - 6 * u]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, "#2b7a4b", 2.5 * u);
    } else {
      const [px, py] = R([[cx + 3 * u * facing, yb + 3 * u]])[0];
      p.ell(px, py, 34 * u, 0.045 * HH, "#16171b", 2.5 * u, 0, 180, deg);
      const [bx, by] = R([[cx, yb - 0.45 * ht]])[0];
      p.ell(bx, by, 7 * u, 6 * u, tall ? "#e8c45a" : "#c9ccd2", 2 * u, 0, 360, deg);
      p.arc(bx, by, 3.5 * u, 2.8 * u, 200, 500, 1.6 * u);
      const [tx, ty] = R([[cx, yb - ht - 6 * u]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, "#2b7a4b", 2.5 * u);
    }
  } else if (o.hat === "cap" || o.hat === "hair" || o.hat === "hair_part" || o.hat === "conductor") {
    const isHair = o.hat === "hair" || o.hat === "hair_part";
    const cut = crown + (isHair ? 0.31 : 0.30) * HH;
    const keep = (x: number, y: number) => y < cut || (side && isHair && x < cx - 6 * u && y < hc + 0.42 * H.b);
    const n = hp.length, startIdx = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
    const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)].filter(([x, y]) => keep(x, y))
      .map(([x, y]) => [cx + (x - cx) * 1.03, hc + (y - hc) * 1.03] as P2);
    if (arc.length < 3) return;
    if (isHair) {
      const [x0, y0] = arc[arc.length - 1], [x1, y1] = arc[0];
      for (let i = 1; i < 6; i++) arc.push([x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6 + (i % 2 ? 4 * u : 0)]);
    }
    const rawCol = isHair ? (o.hair ?? "#4a2e1d") : o.hat === "conductor" ? "#3b5b9a" : (o.cap ?? "#3f6fb5");
    const col = xray ? "#359be0" : rawCol;
    if (isHair) p.gradFill(arc, col, mul(col, SH_FELT), light, 0.45);
    else p.shadedFill(arc, col, mul(col, SH_FELT), light, H.a, 0.35);
    p.rimLight(arc, col, light, isHair ? 2.6 * u : 4.4 * u, isHair ? 0.25 : 0.68);
    if (o.hat === "conductor") {
      p.clip(arc, () => {
        for (let sx = cx - 44 * u; sx <= cx + 44 * u; sx += 9 * u) {
          p.stroke([[sx, crown - 4 * u], [sx, cut + 4 * u]], 2.8 * u, "#eef2f8");
        }
      });
    }
    p.poly(arc, null, ow);
    if (o.hat === "hair") {
      const s = side ? -1 : facing || 1;
      p.stroke([[cx + s * 10 * u, cut - 30 * u], [cx + s * 2 * u, cut - 12 * u]], 1.4 * u);
    } else if (o.hat === "hair_part") {
      const px = cx + 11 * u * (facing || 1);
      p.stroke([[px, crown + 6 * u], [px - 3 * u, cut - 4 * u]], 1.8 * u, shade(col, 0.62));
      p.stroke([[cx - 22 * u, crown + 16 * u], [px - 6 * u, crown + 13 * u]], 1.6 * u, "rgba(255,255,255,0.16)");
    }
    if (o.hat === "cap" || o.hat === "conductor") {
      const deg = (a * 180) / Math.PI;
      if (side) p.poly(R([[cx + 40 * u, cut - 2 * u], [cx + 74 * u, cut + 4 * u], [cx + 40 * u, cut + 6 * u]]), shade(col, 0.8), ow);
      else {
        const s = facing || (rnd(seed, 21) < 0.5 ? -1 : 1), [px, py] = R([[cx + s * 4 * u, cut + 1.5 * u]])[0];
        p.ell(px, py, 32 * u, 0.06 * HH, shade(col, 0.8), ow, 0, 180, deg);
      }
    }
  } else if (o.hat === "guard_cap") {
    const yb = crown + 0.28 * HH, ht = 0.42 * HH, wb = 46 * u, wt = 56 * u;
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx, yb - ht - 6 * u], [cx + wt, yb - ht]]);
    p.shadedFill(body, "#2d3b4c", "#1b2430", light, wt, 0.4);
    p.rimLight(body, "#2d3b4c", light, 3.6 * u, 0.55, 0.2);
    p.clip(body, () => p.band(R([[cx - wt, yb - 5 * u], [cx + wt, yb - 5 * u]]), "#151920", 0.1 * HH, 1.2 * u));
    p.poly(body, null, ow);
    const [bx, by] = R([[cx, yb - 0.52 * ht]])[0];
    p.ell(bx, by, 7 * u, 8 * u, "#e8c45a", 2 * u);
    const [px, py] = R([[cx + 3 * u * facing, yb + 2 * u]])[0];
    p.ell(px, py, 34 * u, 0.055 * HH, "#14161c", 2.8 * u, 0, 180, (a * 180) / Math.PI);
  } else if (o.hat === "emperor") {
    const yb = crown + 0.24 * HH, wt = 52 * u;
    const cap = R([[cx - 38 * u, yb], [cx + 38 * u, yb], [cx + 42 * u, yb - 24 * u], [cx - 42 * u, yb - 24 * u]]);
    p.shadedFill(cap, "#1d1b24", "#0e0d12", light, 40 * u, 0.4);
    p.poly(cap, null, ow);
    p.band(R([[cx - wt, yb - 26 * u], [cx + wt, yb - 26 * u]]), "#1d1b24", 8 * u, 2 * u);
    p.band(R([[cx - wt * 0.85, yb - 14 * u], [cx + wt * 0.85, yb - 14 * u]]), "#e8c45a", 3 * u, 0.8 * u);
    for (const sx of [-1, 1]) {
      const tx = cx + sx * (wt - 8 * u);
      p.stroke(R([[tx, yb - 22 * u], [tx, yb + 6 * u]]), 2 * u, "#e8c45a");
      p.dot(tx, yb - 6 * u, 3 * u, "#e0483e");
      p.dot(tx, yb + 2 * u, 3 * u, "#3cb878");
    }
  } else if (o.hat === "bun_pencil") {
    const bunX = cx - 4 * u, bunY = crown - 4 * u;
    p.ell(bunX, bunY, 20 * u, 16 * u, o.hair ?? "#8b8f96", ow);
    p.band([[bunX - 24 * u, bunY + 8 * u], [bunX + 26 * u, bunY - 12 * u]], "#f2b830", 4.5 * u, 1.5 * u, "round");
    const capArc = hp.filter(([_, y]) => y < crown + 0.36 * HH).map(([x, y]) => [cx + (x - cx) * 1.03, hc + (y - hc) * 1.03] as P2);
    if (capArc.length >= 3) {
      p.shadedFill(capArc, o.hair ?? "#8b8f96", mul(o.hair ?? "#8b8f96", SH_FELT), light, H.a, 0.35);
      p.poly(capArc, null, ow);
    }
  } else if (o.hat === "tophat") {
    const yb = crown + 0.22 * HH, ht = 0.72 * HH, wb = 0.30 * W, wt = 0.32 * W, col = "#2a2733";
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.gradFill(body, col, mul(col, SH_FELT), light, 0.25);
    p.clip(body, () => {
      p.stroke(R([[cx - wt + 7 * u, yb - ht + 4 * u], [cx - wb + 7 * u, yb - 4 * u]]), 5.5 * u, "rgba(255,255,255,0.20)");
      p.band(R([[cx - wt - 4 * u, yb - 0.13 * HH], [cx + wt + 4 * u, yb - 0.13 * HH]]), shade(o.jacket, 0.9), 0.13 * HH, 0.8 * u);
    });
    p.poly(body, null, ow);
    const [bx, by] = R([[cx, yb + 1 * u]])[0];
    p.ell(bx, by, 0.44 * W, 0.048 * HH, "#1d1b22", ow, 0, 360, (a * 180) / Math.PI);
  } else if (o.hat === "bowler") {
    // signature tycoon dome: short round crown + tight curled brim
    const yb = crown + 0.2 * HH, ht = 0.30 * HH, wb = 0.40 * W, wt = 0.31 * W;
    const col = o.cap ?? "#2e2c36";
    const body = R([
      [cx - wb - 6 * u, yb + 2 * u],
      [cx - wt - 10 * u, yb - ht * 0.5],
      [cx - wt, yb - ht],
      [cx - wt * 0.45, yb - ht * 1.07],
      [cx + wt * 0.45, yb - ht * 1.07],
      [cx + wt, yb - ht],
      [cx + wt + 10 * u, yb - ht * 0.55],
      [cx + wb + 6 * u, yb + 2 * u],
    ]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, wt, 0.32);
    p.clip(body, () => {
      p.stroke(R([[cx - wt * 0.7, yb - ht * 1.02], [cx + wt * 0.55, yb - ht * 0.98]]), 4.5 * u, "rgba(255,255,255,0.16)");
      p.band(R([[cx - wb, yb - 0.02 * HH], [cx + wb, yb - 0.02 * HH]]), shade(col, 0.8), 0.09 * HH, 0.8 * u);
    });
    p.poly(body, null, ow);
    p.ell(cx, yb + 2 * u, 0.56 * W, 0.05 * HH, shade(col, 0.72), ow, 0, 360, (a * 180) / Math.PI);
  } else if (o.hat === "flatcap") {
    // soft striped workman's cap, worn flat over the brow with a small front peak
    // the film's cap is a wide beret that overhangs the brow; a narrow one perched on
    // the crown made the head read as bald
    const yb = crown + 0.26 * HH, ht = 0.34 * HH, wb = 0.44 * W, wt = 0.48 * W;
    if (o.hair) {
      const hcol = xray ? "#359be0" : o.hair;
      // side hair hangs from under the cap down past the cheek, not two tufts on top
      for (const s of [-1, 1]) p.ell(cx + s * 0.47 * W, crown + 0.26 * HH, 0.12 * W, 0.24 * HH, hcol, ow);
    }
    const col = o.cap ?? "#2f5f86";
    const body = R([
      [cx - wb - 4 * u, yb + 3 * u],
      [cx - wt, yb - ht * 0.55],
      [cx - wt * 0.35, yb - ht],
      [cx + wt * 0.5, yb - ht * 0.98],
      [cx + wt + 5 * u, yb - ht * 0.5],
      [cx + wb + 2 * u, yb + 3 * u],
    ]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, wt, 0.3);
    if (o.stripes) {
      p.clip(body, () => {
        for (let sx = -wt; sx <= wt; sx += 11 * u) {
          p.path([[cx + sx, yb - ht - 8 * u], [cx + sx + 6 * u, yb - ht - 8 * u], [cx + sx + 6 * u, yb + 8 * u], [cx + sx, yb + 8 * u]], true);
          p.g.fillStyle = o.stripes as string;
          p.g.fill();
        }
      });
      const out = R([...body]);
      p.poly(out, null, ow);
    } else {
      p.poly(body, null, ow);
    }
    const [px, py] = R([[cx + 4 * u * facing, yb + 3 * u]])[0];
    p.ell(px, py, 40 * u, 0.05 * HH, shade(col, 0.62), ow, 0, 180, (a * 180) / Math.PI);
    p.ell(cx, yb - ht * 1.06, 4 * u, 4 * u, shade(col, 1.22), 1.6 * u);
  } else if (o.hat === "bonnet") {
    const [bx, by] = R([[cx + (side ? 6 * u : 0), crown + 0.16 * HH]])[0];
    p.arc(bx, by, 0.5 * W, 0.2 * HH, 200, 340, 7 * u, BONNET_BRIM);
    p.arc(bx, by, 0.5 * W + 3.5 * u, 0.2 * HH + 3.5 * u, 200, 340, 1.2 * u);
    const cy = hc + H.b * 0.98;
    p.stroke([[cx - 14 * u, cy - 4 * u], [cx, cy + 2 * u], [cx + 14 * u, cy - 4 * u]], 2 * u, BONNET_BRIM);
  }
};

// ---------------- bodies ----------------
export type Arms = [P2[], P2[]];
export type Prop =
  | null
  | "icecream"
  | "shako"
  | "roller"
  | "wheel"
  | "donut"
  | "clipboard"
  | "wallet"
  | "stopwatch"
  | "newspaper"
  | "contract"
  | "cash"
  | "stamp"
  | "briefcase"
  | ["hammer", number]
  | ["stamp", number]
  | ["cash", number];

const BUILD: Record<Build, { a: number; torso: number; legs: number; tw: number }> = {
  adult: { a: 118, torso: 1.10, legs: 1.40, tw: 0.78 },
  stout: { a: 118, torso: 1.15, legs: 1.32, tw: 0.88 },
  kid: { a: 112, torso: 0.85, legs: 1.00, tw: 0.72 },
};

export type ArmPose = "hang" | "hip" | "point" | "raise" | "think" | "shrug" | "wave";

export type FrontOpts = {
  phase?: number;
  expr?: Expr;
  mode?: "march" | "stroll" | "run" | "dive" | "stand" | "sit" | "fall" | "crouch" | "lean";
  look?: number;
  eyeLook?: [number, number];
  browLift?: number;
  blink?: boolean | number;
  lift?: number;
  prop?: Prop;
  tilt?: number;
  headTilt?: number;
  headOff?: [number, number];
  headSquash?: number;
  squash?: number;
  inflate?: number;
  spineCurve?: number;
  hop?: number;
  knees?: number;
  wave?: number;
  armL?: ArmPose;
  armR?: ArmPose;
  armK?: number;
  bend?: number;
  xray?: boolean;
  mouthOpen?: Viseme;
  /** Feet floor Y inside design coords (default 975 inside 600x1000; pass ~1080 with 600x1120 box to prevent tall-hat clipping). */
  soleY?: number;
  faceTint?: string;
  light?: number;
  facing?: -1 | 0 | 1;
  seed?: number;
};

const footStroke = (p: Pen, a: P2, b: P2, w: number, col: string) => {
  if (col !== INK) p.stroke([a, b], w + 3, INK);
  p.stroke([a, b], w, col);
};

export const bodyFront = (p: Pen, o: Outfit, opts: FrontOpts) => {
  const {
    phase = 0, expr = "neutral", mode = "march", look = 0, eyeLook, browLift = 0, blink = false, lift = 60, prop = null, tilt = 0,
    headTilt = 0, headOff, headSquash = 1, squash = 1, inflate = 1, spineCurve = 0, hop = 0, knees = 0,
    wave, armL, armR, armK = 1, bend = 0, xray = false, mouthOpen = "auto", faceTint, light = DEF_LIGHT, facing = 0, seed = 1,
  } = opts;
  const Bd = BUILD[o.build ?? "adult"];
  const skin = xray ? "#7ce0ff" : (faceTint ?? o.skin ?? SKIN);
  const jacketCol = xray ? "#45b8f2" : o.jacket;
  const two = Math.PI * 2, lid = lidOf(blink);
  const H = headBlob(seed, Bd.a, facing), W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  const tall = (1 + Bd.torso + Bd.legs) * HH;
  const baseSole = opts.soleY ?? 975;
  // Keep run feet grounded through nearly the whole stride (lift height belongs in 3D card pos.y, not canvas slicing!)
  const runHop = mode === "run" ? Math.max(0, Math.abs(Math.sin(two * phase)) - 0.90) * 0.14 * HH : 0;
  const sole = baseSole - runHop;
  const bob = mode === "march" ? 0.022 * tall * Math.cos(2 * two * phase)
    : mode === "stroll" ? 0.016 * tall * Math.cos(2 * two * phase)
    : mode === "run" ? 0.024 * tall * Math.cos(2 * two * phase)
    : 0;
  const kneeSink = (Math.max(0, knees) * 0.34 + (mode === "dive" ? 0.24 : 0)) * HH;
  const torsoBot = mode === "sit" ? sole - 0.28 * HH
    : mode === "crouch" ? sole - 0.86 * Bd.legs * HH + bob + kneeSink * 0.5
    : sole - Bd.legs * HH + bob + kneeSink;
  const chin = torsoBot - Bd.torso * HH, hc = chin - H.b, crown = hc - H.b, hipY = torsoBot - 0.12 * HH;
  const thick = thickAngle(light), ow = 5 * u;
  const legCol = xray ? "#3694cc" : mix(o.pants, INK, 0.55), armCol = xray ? "#3694cc" : mix(jacketCol, INK, 0.2), footCol = xray ? "#3694cc" : o.boots;
  const legW = 5.8 * u, footW = 7.5 * u;

  // Apply volume-conserving elastic squash/stretch & organic rubber-hose spine curvature globally on Pen!
  const syAll = clamp(squash, 0.78, 1.18);
  p.xform = (Math.abs(syAll - 1) > 0.002 || Math.abs(spineCurve) > 0.002)
    ? { sx: 1 / Math.sqrt(syAll), sy: syAll, ox: 300, oy: sole, bow: spineCurve, by: Math.max(220, sole - crown) }
    : null;
  p.rot = null;
  if (mode === "sit") {
    for (const side of [-1, 1]) {
      const h: P2 = [300 + side * 14 * u, hipY], k: P2 = [300 + side * 34 * u, hipY + 0.18 * HH], f: P2 = [300 + side * 40 * u, sole - 8 * u];
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, [f[0] - side * 2 * u, f[1]], [f[0] + side * 11 * u, f[1] - 4 * u], footW, footCol);
    }
  } else if (mode === "crouch" || mode === "dive") {
    const dir = facing || 1;
    const kick = mode === "dive" ? -dir * 26 * u : 0;
    for (const side of [-1, 1]) {
      const hx = 300 + side * 14 * u, fx = 300 + side * 23 * u + kick, fy = sole - (mode === "dive" ? 18 * u : 4 * u);
      const k: P2 = [300 + side * 28 * u + kick * 0.45, (hipY + fy) * 0.5 - 5 * u];
      p.stroke(curve([hx, hipY], k, [fx, fy]), legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 12 * u, fy + (mode === "dive" ? 4 * u : 0.5 * u)], footW, footCol);
    }
  } else if (mode === "fall") {
    const legs: [P2, P2, P2][] = [
      [[300 - 15 * u, hipY], [300 - 46 * u, hipY + 0.5 * HH], [300 - 70 * u, hipY + 0.72 * HH]],
      [[300 + 15 * u, hipY], [300 + 50 * u, hipY + 0.45 * HH], [300 + 76 * u, hipY + 0.22 * HH]],
    ];
    legs.forEach(([h, k, f], i) => {
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, f, [f[0] + (i ? 14 : -14) * u, f[1] + (i ? -6 : 4) * u], footW, footCol);
    });
  } else if (o.dress || o.torsoMode === "robe") {
    for (const side of [-1, 1]) {
      const fx = 300 + side * 12 * u, fy = sole - 4 * u;
      p.stroke([[fx, sole - 0.4 * HH], [fx + side * u, fy]], legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 12 * u, fy + u], footW, footCol);
    }
  } else {
    const dir = facing || 1;
    const L = mode === "run" ? lift * 1.15 : mode === "march" ? lift * 1.15 : mode === "stroll" ? lift * 0.62 : 0;
    const kn = Math.max(0, knees);
    const hp = clamp(hop, 0, 1);
    const swing = mode === "run" ? 22 * u : 0;
    for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
      const sVal = Math.sin(two * (phase + ph));
      const up = Math.max(0, sVal) * L + hp * (16 + side * 6) * u;
      const strideX = sVal * swing - dir * hp * 16 * u;
      const hx = 300 + side * 13.5 * u;
      const fx = 300 + side * (16.5 * u + kn * 4 * u) + strideX;
      const fy = sole - 4 * u - up;
      // Distinct bent-knee joint for run recovery, deep anticipation crouch (knees>0), and airborne tuck (hop>0)
      const kBendX = kn * (side * 24 * u + dir * 18 * u) + hp * (dir * 22 * u + side * 8 * u) + (mode === "run" && sVal > 0 ? dir * 16 * u * sVal : 0);
      const kBendY = -kn * 8 * u - hp * 16 * u - up * 0.14;
      const k: P2 = [(hx + fx) * 0.5 + side * 4.5 * u + kBendX, (hipY + fy) * 0.5 + kBendY];
      p.stroke(curve([hx, hipY], k, [fx, fy]), legW, legCol);
      const footTilt = hp > 0.05 ? hp * 5 * u : (mode === "run" && sVal < -0.2 ? -4 * u : 0.5 * u);
      footStroke(p, [fx - side * 2 * u, fy], [fx + side * 11.5 * u, fy + footTilt], footW, footCol);
    }
  }

  const sway = mode === "run" ? 4.2 * Math.sin(two * phase) : mode === "march" ? 1.8 * Math.sin(two * phase) : mode === "stroll" ? 1.6 * Math.sin(two * phase) : 0;
  const poseTilt = mode === "dive" ? 24 * (facing || 1) : mode === "run" ? 11 * (facing || 1) : mode === "crouch" ? 10 * (facing || 1) : mode === "lean" ? 8 * (facing || 1) : 0;
  const A = tilt + bend + poseTilt + sway;
  p.rot = A ? [rad(A), 300, hipY] : null;
  const dress = (!!o.dress || o.torsoMode === "robe") && mode !== "sit" && mode !== "fall";
  const T: Blob = {
    // Measured against the film: its shoulders are about 1.2x the head width, ours
    // were 0.72x, so the cast read as a lollipop. 1.16 widens the torso to match.
    a: (((Bd.tw / 2) * W) / 1.04) * clamp(inflate, 0.72, 1.72) * 1.16, b: 0.5 * (torsoBot - (chin - 0.22 * HH)), nTop: 2.08, nBot: 2.52,
    egg: o.build === "stout" ? 0.14 : 0.08, asym: 0.035 * facing, rot: 0, noise: 0.004, seed: seed + 7,
  };
  const tcx = 300 + 2 * u * facing, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const sh = (side: number): P2 => [tcx + side * 0.84 * T.a, chin + 0.14 * HH];
  const hang = (side: number, fwd: number): [P2, P2, P2] => {
    const S = sh(side), ex = tcx + side * (1.16 * T.a + 5 * u);
    const hx = tcx + side * (1.12 * T.a + 4 * u) - side * 5 * u * Math.max(0, fwd) + side * 4 * u * Math.max(0, -fwd);
    return [S, [ex, S[1] + 0.44 * HH], [hx, torsoBot - 0.02 * HH - Math.abs(fwd) * 9 * u]];
  };
  const armGesture = (side: number, pose: ArmPose, fwd: number): { pts: [P2, P2, P2]; front: boolean; hand: number } => {
    const S = sh(side), H0 = hang(side, fwd), ak = clamp(armK, 0, 1);
    let tgt: [P2, P2, P2] = H0;
    let front = false;
    if (pose === "hip") {
      tgt = [S, [tcx + side * (1.36 * T.a + 9 * u), S[1] + 0.36 * HH], [tcx + side * (0.94 * T.a), torsoBot - 0.22 * HH]];
      front = true;
    } else if (pose === "point") {
      const dir = facing || side;
      tgt = [S, [tcx + side * (1.18 * T.a + 10 * u), S[1] + 0.22 * HH], [tcx + dir * (1.55 * T.a + 24 * u), S[1] + 0.06 * HH]];
      front = true;
    } else if (pose === "raise") {
      tgt = [S, [tcx + side * (1.22 * T.a + 12 * u), S[1] - 0.12 * HH], [tcx + side * (1.12 * T.a + 18 * u), S[1] - 0.56 * HH]];
      front = false;
    } else if (pose === "think") {
      tgt = [S, [tcx + side * (1.24 * T.a + 8 * u), S[1] + 0.14 * HH], [tcx + side * 11 * u, chin + 2 * u]];
      front = true;
    } else if (pose === "shrug") {
      tgt = [S, [tcx + side * (1.26 * T.a + 12 * u), S[1] + 0.26 * HH], [tcx + side * (1.42 * T.a + 22 * u), S[1] + 0.02 * HH]];
      front = false;
    } else if (pose === "wave") {
      const wv = wave ?? 0.6;
      tgt = [S, [tcx + side * (1.14 * T.a + 10 * u + 3 * u * wv), S[1] - 0.20 * HH], [tcx + side * (1.22 * T.a + 16 * u + 12 * u * wv), S[1] - 0.58 * HH]];
      front = false;
    }
    return { pts: [S, lerp2(H0[1], tgt[1], ak), lerp2(H0[2], tgt[2], ak)], front, hand: 4.8 * u };
  };
  const sw = mode === "run" ? 1.45 * Math.sin(two * phase) : mode === "march" || mode === "stroll" ? Math.sin(two * phase) : 0;
  const R0: P2 = [300 + 47 * u, torsoBot + 0.12 * HH], R1: P2 = [300 + 64 * u, crown - 0.32 * HH];
  const rifle = !!o.rifle && (mode === "march" || mode === "stand" || mode === "stroll");
  type Arm = { pts: [P2, P2, P2]; front: boolean; hand?: number };
  const arms: Arm[] = [];
  const pKind = Array.isArray(prop) ? prop[0] : prop;
  const pVal = Array.isArray(prop) ? prop[1] : 0.5;
  const holdProp = pKind === "icecream" || pKind === "roller" || pKind === "donut" || pKind === "newspaper" || pKind === "contract" || pKind === "cash";

  if (mode === "sit" && !Array.isArray(prop) && prop !== "stamp" && prop !== "cash") {
    for (const side of [-1, 1]) {
      const custom = side === -1 ? armL : armR;
      if (custom) arms.push(armGesture(side, custom, 0));
      else arms.push({ pts: [sh(side), [tcx + side * (1.12 * T.a + 6 * u), sh(side)[1] + 0.42 * HH], [tcx + side * (1.08 * T.a + 6 * u), torsoBot - 0.04 * HH]], front: true, hand: 4.4 * u });
    }
  } else if (mode === "fall") {
    for (const side of [-1, 1]) arms.push({ pts: [sh(side), [tcx + side * (1.15 * T.a + 12 * u), sh(side)[1] - 0.25 * HH], [tcx + side * (1.3 * T.a + 24 * u), sh(side)[1] - 0.68 * HH]], front: false, hand: 4.8 * u });
  } else if (pKind === "newspaper") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (1.12 * T.a + 7 * u), S[1] + 0.36 * HH], [tcx + side * 22 * u, S[1] + 0.30 * HH]], front: true, hand: 4.6 * u });
    }
  } else if (pKind === "stamp") {
    // Dedicate facing-side arm cleanly to gripping & slamming the rubber stamp onto desk paperwork
    const sSide = facing < 0 ? -1 : 1;
    const S = sh(sSide), k = clamp(pVal, 0, 1);
    const otherSide = -sSide;
    const customOther = otherSide === -1 ? armL : armR;
    arms.push(customOther ? armGesture(otherSide, customOther, 0) : { pts: hang(otherSide, 0), front: false, hand: 4.6 * u });
    const E = lerp2([tcx + sSide * (1.05 * T.a + 10 * u), S[1] - 0.16 * HH], [tcx + sSide * (1.32 * T.a + 16 * u), S[1] + 0.34 * HH], k);
    const Hd = lerp2([tcx + sSide * (0.85 * T.a + 16 * u), S[1] - 0.46 * HH], [tcx + sSide * (1.65 * T.a + 36 * u), S[1] + 0.58 * HH], k);
    arms.push({ pts: [S, E, Hd], front: true, hand: 5.0 * u });
  } else {
    if (armL) arms.push(armGesture(-1, armL, -sw));
    else arms.push({ pts: prop === "shako" ? hang(-1, 0) : hang(-1, -sw), front: false, hand: 4.8 * u });
    if (rifle) {
      arms.push({ pts: [sh(1), [tcx + 1.12 * T.a + 5 * u, sh(1)[1] + 0.45 * HH], lerp2(R0, R1, 0.1)], front: false, hand: 4.8 * u });
    } else if (armR) {
      arms.push(armGesture(1, armR, sw));
    } else if (wave !== undefined) {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.12 * T.a + 10 * u + 3 * u * wave, S[1] - 0.22 * HH], [tcx + 1.20 * T.a + 15 * u + 12 * u * wave, S[1] - 0.6 * HH]], front: false, hand: 4.8 * u });
    } else if (pKind === "stopwatch") {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.12 * T.a + 9 * u, S[1] + 0.16 * HH], [tcx + 0.98 * T.a + 18 * u, S[1] - 0.14 * HH]], front: true, hand: 4.8 * u });
    } else if (pKind === "wallet") {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.12 * T.a + 8 * u, S[1] + 0.38 * HH], [tcx + 0.88 * T.a + 16 * u, S[1] + 0.24 * HH]], front: true, hand: 4.8 * u });
    } else if (pKind === "clipboard") {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.04 * T.a + 8 * u, S[1] + 0.34 * HH], [tcx + 0.62 * T.a, S[1] + 0.18 * HH]], front: true, hand: 4.8 * u });
    } else if (holdProp) {
      const S = sh(1), liftOff = pKind === "cash" ? (1 - pVal) * 0.22 * HH : 0;
      arms.push({ pts: [S, [tcx + 1.14 * T.a + 7 * u, S[1] + 0.34 * HH - liftOff * 0.5], [tcx + 0.58 * T.a, S[1] + 0.24 * HH - liftOff]], front: true, hand: 4.6 * u });
    } else if (pKind === "briefcase") {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.16 * T.a + 6 * u, S[1] + 0.42 * HH], [tcx + 1.16 * T.a + 7 * u, torsoBot + 0.02 * HH]], front: true, hand: 4.6 * u });
    } else if (pKind === "wheel") {
      for (const side of [-1, 1]) {
        const S = sh(side);
        arms.push({ pts: [S, [tcx + side * (0.95 * T.a), S[1] + 0.35 * HH], [tcx + side * 0.42 * T.a, S[1] + 0.22 * HH]], front: side === 1, hand: 4.6 * u });
      }
    } else if (pKind === "hammer") {
      const S = sh(1), k = clamp(pVal, 0, 1);
      const E = lerp2([tcx + 1.12 * T.a + 10 * u, S[1] - 0.15 * HH], [tcx + 1.2 * T.a + 10 * u, S[1] + 0.3 * HH], k);
      const Hd = lerp2([tcx + 1.15 * T.a + 14 * u, S[1] - 0.55 * HH], [tcx + 1.45 * T.a + 22 * u, S[1] + 0.35 * HH], k);
      arms.push({ pts: [S, E, Hd], front: true, hand: 4.8 * u });
    } else arms.push({ pts: hang(1, sw), front: false, hand: 4.8 * u });
  }

  const drawArm = (a: Arm) => {
    p.stroke(curve(a.pts[0], a.pts[1], a.pts[2]), legW, armCol);
    const hr = Math.max(a.hand ?? 0, 6 * u);
    p.ell(a.pts[2][0], a.pts[2][1], hr, hr, skin, 1.6 * u);
  };
  if (rifle) {
    p.band([R0, R1], "#7a4b2a", 5 * u, 1.5 * u, "round");
    p.band([lerp2(R0, R1, 0.6), R1], "#8d949c", 2.4 * u, 1.2 * u, "round");
  }
  if (o.sword && mode !== "sit") {
    const s0: P2 = [tcx - 0.75 * T.a, torsoBot - 0.2 * HH];
    p.band([s0, [s0[0] - Math.sin(rad(25)) * 0.8 * HH, s0[1] + Math.cos(rad(25)) * 0.8 * HH]], "#c9ccd2", 3 * u, 1.2 * u, "round");
  }
  for (const a of arms) if (!a.front) drawArm(a);

  if (dress) {
    const robeCol = o.torsoMode === "robe" ? jacketCol : o.dress!;
    const D: Blob = { a: 0.5 * W * 0.94, b: 0.5 * ((sole - 0.35 * HH) - (chin - 0.2 * HH)), nTop: 2.0, nBot: 3.0, egg: 0.32, asym: 0.03 * facing, rot: 0, noise: 0.006, seed: seed + 9 };
    const dp = blobPts(300, sole - 0.35 * HH - D.b, D);
    p.gradFill(dp, robeCol, mul(robeCol, SH_CLOTH), light);
    if (o.torsoMode === "robe") {
      p.clip(dp, () => {
        p.band([[300 - 30 * u, chin + 8 * u], [300 + 2 * u, chin + 38 * u], [300 + 30 * u, chin + 8 * u]], "#d9a441", 5 * u, 1.2 * u);
        if (o.sash) p.band([[300 - 44 * u, hipY - 0.2 * HH], [300 + 44 * u, hipY - 0.2 * HH]], o.sash, 0.1 * HH, 1.4 * u);
      });
    }
    p.inkRing(dp, ow, thick);
    if (o.dress) {
      const Sw: Blob = { a: 0.37 * W, b: 0.3 * HH, nTop: 2.2, nBot: 2.4, egg: 0.1, asym: 0, rot: 0, noise: 0.006, seed: seed + 8 };
      const sp = blobPts(300, chin + 0.12 * HH, Sw);
      p.gradFill(sp, jacketCol, mul(jacketCol, SH_CLOTH), light);
      p.inkRing(sp, ow * 0.9, thick);
    }
  } else {
    // Cut-out thickness: a dark copy of the torso shifted away from the key light
    // peeks out along the shadow side. The film's figures are flat cards but they
    // read solid because of this edge, so the silhouette is not a sticker.
    const ox = -Math.cos(light) * 0.09 * T.a, oy = -Math.sin(light) * 0.05 * T.b;
    p.path(blobPts(tcx + ox, tcy + oy, T), true);
    p.g.fillStyle = mix(jacketCol, INK, 0.5);
    p.g.fill();
    p.gradFill(tp, jacketCol, mul(jacketCol, SH_CLOTH), light);
    p.clip(tp, () => {
      const pFrac = o.pantsTop ?? (o.tie ? 0.22 : 0.18);
      if (pFrac > 0 && !xray) {
        const wy = torsoBot - pFrac * (torsoBot - chin);
        p.poly([[tcx - 1.3 * T.a, wy], [tcx + 1.3 * T.a, wy], [tcx + 1.3 * T.a, torsoBot + 0.1 * HH], [tcx - 1.3 * T.a, torsoBot + 0.1 * HH]], o.pants, 0);
        p.stroke([[tcx - 1.3 * T.a, wy], [tcx + 1.3 * T.a, wy]], 2.2 * u, INK);
        if (o.waistBelt || (!o.overalls && !o.sash && (o.tie || o.collar))) {
          const bc = typeof o.waistBelt === "string" ? o.waistBelt : "#1a1720";
          p.band([[tcx - 1.3 * T.a, wy + 2 * u], [tcx + 1.3 * T.a, wy + 2 * u]], bc, 5.2 * u, 1.2 * u);
          p.poly(rrect(tcx + 2 * u * facing - 4.5 * u, wy - 2.2 * u, tcx + 2 * u * facing + 4.5 * u, wy + 5.8 * u, 1.4 * u), "#d9dde6", 1.4 * u);
        }
      }
      if (o.overalls) {
        p.poly([[tcx - 1.25 * T.a, chin + 0.24 * HH], [tcx + 1.25 * T.a, chin + 0.24 * HH], [tcx + 1.25 * T.a, torsoBot + 0.05 * HH], [tcx - 1.25 * T.a, torsoBot + 0.05 * HH]], o.overalls, 0);
        for (const s of [-1, 1]) {
          p.band([[tcx + s * 0.42 * T.a, chin - 0.05 * HH], [tcx + s * 0.42 * T.a, chin + 0.28 * HH]], o.overalls, 7 * u, 1.4 * u);
          p.dot(tcx + s * 0.42 * T.a, chin + 0.28 * HH, 2.8 * u, "#f0c84b");
        }
      }
      if (o.tie) {
        const tx = tcx + 2 * u * facing;
        p.poly([[tx - 15 * u, chin + 1 * u], [tx + 15 * u, chin + 1 * u], [tx, chin + 26 * u]], WHITE, 1.4 * u);
      } else if (o.collar) {
        const tx = tcx + 2 * u * facing;
        const cCol = typeof o.collar === "string" ? o.collar : mix(jacketCol, WHITE, 0.78);
        for (const s of [-1, 1]) {
          p.poly([[tx, chin + 2 * u], [tx + s * 15 * u, chin + 2 * u], [tx + s * 12 * u, chin + 15 * u], [tx + s * 2.5 * u, chin + 10 * u]], cCol, 1.5 * u);
        }
      }
      if (o.belt) {
        for (const s of [-1, 1]) p.band([[tcx - s * 0.75 * T.a, chin - 0.05 * HH], [tcx + s * 0.8 * T.a, torsoBot - 0.1 * HH]], o.belt!, 5.5 * u, 1.8 * u);
        const xc = tcx + 0.025 * T.a, yc = chin - 0.05 * HH + (torsoBot - 0.1 * HH - (chin - 0.05 * HH)) * (0.75 / 1.55);
        p.poly([[xc - 3.5 * u, yc - 3.5 * u], [xc + 3.5 * u, yc - 3.5 * u], [xc + 3.5 * u, yc + 3.5 * u], [xc - 3.5 * u, yc + 3.5 * u]], "#d9dde0", 1.5 * u);
      }
      if (o.sash) p.band([[tcx - 1.3 * T.a, torsoBot - 0.32 * HH], [tcx + 1.3 * T.a, torsoBot - 0.32 * HH]], o.sash, 0.13 * HH, 1.8 * u);
      if (o.vest) {
        p.poly([[tcx - 1.05 * T.a, chin - 0.1 * HH], [tcx + 1.05 * T.a, chin - 0.1 * HH], [tcx + 1.15 * T.a, torsoBot - 0.04 * HH], [tcx - 1.15 * T.a, torsoBot - 0.04 * HH]], o.vest, 0);
        for (const ry of [torsoBot - 0.36 * HH, torsoBot - 0.18 * HH]) {
          p.band([[tcx - 1.2 * T.a, ry], [tcx + 1.2 * T.a, ry]], "#f5f4d6", 0.065 * HH, 1.2 * u);
        }
      }
      const jacketV = o.lapels ?? (o.tie || o.collar);
      if (jacketV) {
        const lx = tcx + 2 * u * facing;
        const lc = typeof o.lapels === "string" ? o.lapels : shade(jacketCol, 0.80);
        for (const s of [-1, 1]) {
          p.poly([
            [lx + s * 0.13 * T.a, chin + 0.06 * HH],
            [lx + s * 0.48 * T.a, chin - 0.02 * HH],
            [lx + s * 0.40 * T.a, chin + 0.42 * HH],
            [lx + s * 0.12 * T.a, chin + 0.74 * HH],
            [lx + s * 0.10 * T.a, chin + 0.24 * HH],
          ], lc, 1.4 * u);
        }
        if (o.tie) {
          const tx = tcx + 2 * u * facing;
          p.poly([[tx - 6 * u, chin + 2 * u], [tx + 6 * u, chin + 2 * u], [tx + 4.4 * u, chin + 9 * u], [tx - 4.4 * u, chin + 9 * u]], o.tie, 1.5 * u);
          p.poly([[tx - 5 * u, chin + 9 * u], [tx + 5 * u, chin + 9 * u], [tx + 6 * u, chin + 24 * u], [tx, chin + 32 * u], [tx - 6 * u, chin + 24 * u]], o.tie, 1.5 * u);
        }
        p.band([[lx - 0.30 * T.a, chin + 0.36 * HH], [lx - 0.06 * T.a, chin + 0.36 * HH]], shade(jacketCol, 0.74), 4.2 * u, 1.1 * u);
      }
      if (o.pocketWatch) {
        const cy = chin + 0.30 * HH;
        p.arc(tcx - 0.02 * T.a, cy + 0.16 * HH, 0.17 * T.a, 0.10 * HH, 20, 160, 2.4 * u, "#e8c85a");
        p.dot(tcx - 0.19 * T.a, cy + 0.10 * HH, 2.8 * u, "#e8c85a");
      }
      if (!o.overalls) for (let i = 0; i < (jacketV ? 3 : 4); i++) {
        const y = chin + 0.12 * HH + i * 0.2 * HH;
        if (o.sash && Math.abs(y - (torsoBot - 0.32 * HH)) < 0.08 * HH) continue;
        const bx = jacketV ? tcx - 0.20 * T.a : tcx + 2 * u * facing;
        p.dot(bx, y, 2.2 * u + 0.8 * u, INK); p.dot(bx, y, 2.2 * u, o.buttons ?? shade(jacketCol, 0.7));
      }
    });
    if (o.sash) { const s = facing || 1; p.poly([[tcx + s * 0.55 * T.a, torsoBot - 0.3 * HH], [tcx + s * 0.75 * T.a, torsoBot + 0.05 * HH], [tcx + s * 0.45 * T.a, torsoBot + 0.02 * HH]], o.sash, 1.6 * u); }
    if (xray) p.stroke([[tcx, chin + 6 * u], [tcx - 3 * u, chin + 32 * u], [tcx + 2 * u, hipY]], 7 * u, "#fff3a6");
    p.rimLight(tp, jacketCol, light, 5.0 * u, 0.78, 0.18);
    p.inkRing(tp, ow, thick, 0.34);
  }

  let didDualNewspaper = false;
  const propArm = arms[arms.length - 1];
  for (const a of arms) if (a.front) {
    drawArm(a);
    const [hx, hy] = a.pts[2];
    if (pKind === "newspaper") {
      if (!didDualNewspaper) {
        didDualNewspaper = true;
        const nx = tcx, ny = chin + 0.30 * HH;
        p.poly(rrect(nx - 26 * u, ny - 20 * u, nx + 26 * u, ny + 42 * u, 3 * u), "#efe6ce", 2.2 * u);
        p.poly(rrect(nx - 20 * u, ny - 14 * u, nx + 20 * u, ny - 5 * u, 1.5 * u), "#2a2630", 0);
        p.poly(rrect(nx - 18 * u, ny + 1 * u, nx + 18 * u, ny + 16 * u, 2 * u), "#d4cab2", 1.2 * u);
        p.stroke([[nx - 17 * u, ny + 23 * u], [nx + 17 * u, ny + 23 * u]], 1.8 * u, "#5e574e");
        p.stroke([[nx - 17 * u, ny + 30 * u], [nx + 15 * u, ny + 30 * u]], 1.8 * u, "#5e574e");
        p.stroke([[nx - 17 * u, ny + 37 * u], [nx + 10 * u, ny + 37 * u]], 1.8 * u, "#5e574e");
      }
      p.dot(hx, hy, 4.4 * u);
      continue;
    }
    if (a !== propArm) continue;
    if (pKind === "icecream") {
      p.poly([[hx - 8 * u, hy - 12 * u], [hx + 8 * u, hy - 12 * u], [hx, hy + 7 * u]], "#e0a35a", 1.8 * u);
      p.ell(hx, hy - 19 * u, 11 * u, 10 * u, "#f7c6d9", 2.2 * u);
      p.dot(hx, hy, 5.5 * u);
    } else if (pKind === "donut") {
      p.ell(hx, hy - 10 * u, 15 * u, 14 * u, "#e8a864", 2.6 * u);
      p.ell(hx, hy - 10 * u, 12.5 * u, 11.5 * u, "#ff87b8", 0);
      p.ell(hx, hy - 10 * u, 4.5 * u, 4.2 * u, "#f7f7fa", 2 * u);
      p.dot(hx, hy, 5.5 * u);
    } else if (pKind === "clipboard") {
      const Rc = (pts: P2[]) => rotPts(pts, rad(-8), hx, hy);
      p.poly(Rc(rrect(hx - 18 * u, hy - 30 * u, hx + 18 * u, hy + 16 * u, 4 * u)), "#d8b484", 2.5 * u);
      p.poly(Rc(rrect(hx - 14 * u, hy - 25 * u, hx + 14 * u, hy + 11 * u, 2 * u)), WHITE, 1.5 * u);
      p.poly(Rc(rrect(hx - 6 * u, hy - 32 * u, hx + 6 * u, hy - 25 * u, 2 * u)), "#7e8590", 2 * u);
      for (let li = 0; li < 4; li++) p.stroke(Rc([[hx - 9 * u, hy - 16 * u + li * 7 * u], [hx + 9 * u, hy - 16 * u + li * 7 * u]]), 1.5 * u, "#556070");
    } else if (pKind === "wallet") {
      const Rw = (pts: P2[]) => rotPts(pts, rad(10), hx, hy);
      p.poly(Rw(rrect(hx - 17 * u, hy - 13 * u, hx + 17 * u, hy + 11 * u, 3 * u)), "#78492a", 2.6 * u);
      p.stroke(Rw([[hx, hy - 13 * u], [hx, hy + 11 * u]]), 1.8 * u, INK);
      p.poly(Rw(rrect(hx - 13 * u, hy - 9 * u, hx - 3 * u, hy + 7 * u, 1.5 * u)), "#e6edf4", 1.4 * u);
      p.dot(hx - 14 * u, hy, 5.2 * u);
    } else if (pKind === "stopwatch") {
      p.ell(hx, hy - 16 * u, 11 * u, 11 * u, "#f4f6fa", 2.8 * u);
      p.stroke([[hx, hy - 16 * u], [hx, hy - 23 * u]], 2 * u, "#e0483e");
      p.stroke([[hx, hy - 16 * u], [hx + 6 * u, hy - 16 * u]], 1.8 * u, INK);
      p.dot(hx, hy, 5.5 * u);
    } else if (pKind === "roller") {
      p.band([[hx, hy + 18 * u], [hx + 16 * u, hy - 58 * u]], "#5a3d2b", 4 * u, 1.3 * u, "round");
      p.band([[hx + 16 * u, hy - 58 * u], [hx + 28 * u, hy - 68 * u]], "#9aa2ae", 2.8 * u, 1 * u, "round");
      p.poly(rrect(hx + 8 * u, hy - 84 * u, hx + 48 * u, hy - 64 * u, 6 * u), "#f6f2e8", 2.5 * u);
      p.dot(hx, hy, 4.5 * u);
    } else if (pKind === "contract") {
      p.poly(rrect(hx - 18 * u, hy - 48 * u, hx + 22 * u, hy + 10 * u, 3 * u), "#f8efd8", 2.4 * u);
      p.poly(rrect(hx - 13 * u, hy - 42 * u, hx + 17 * u, hy - 35 * u, 1.5 * u), "#3b3540", 0);
      p.stroke([[hx - 12 * u, hy - 28 * u], [hx + 16 * u, hy - 28 * u]], 1.8 * u, "#524a42");
      p.stroke([[hx - 12 * u, hy - 20 * u], [hx + 14 * u, hy - 20 * u]], 1.8 * u, "#524a42");
      p.stroke([[hx - 12 * u, hy - 12 * u], [hx + 8 * u, hy - 12 * u]], 1.8 * u, "#524a42");
      p.dot(hx + 11 * u, hy - 2 * u, 5.4 * u, "#c43030");
      p.dot(hx, hy, 4.5 * u);
    } else if (pKind === "cash") {
      const fanSpread = 12 + 8 * Math.sin(pVal * Math.PI);
      for (const aDeg of [-fanSpread, 0, fanSpread]) {
        const bill = rotPts(rrect(hx - 20 * u, hy - 32 * u, hx + 18 * u, hy - 8 * u, 3 * u), rad(aDeg), hx, hy);
        p.poly(bill, "#64aa58", 2.2 * u);
      }
      p.dot(hx, hy, 4.5 * u);
    } else if (pKind === "stamp") {
      // Chunky lathe wooden stamp + red rubber base clearly gripped inside character fist!
      const sDir = facing < 0 ? -1 : 1;
      const ang = rad(sDir * clamp(1 - pVal, 0, 1) * 28);
      const Rs = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.poly(Rs(rrect(hx - 15 * u, hy + 2 * u, hx + 15 * u, hy + 12 * u, 2 * u)), "#a6242a", 2.0 * u);
      p.poly(Rs(rrect(hx - 14 * u, hy - 5 * u, hx + 14 * u, hy + 3 * u, 2 * u)), "#5a3824", 2.2 * u);
      p.poly(Rs([[hx - 5 * u, hy - 24 * u], [hx + 5 * u, hy - 24 * u], [hx + 3.5 * u, hy - 4 * u], [hx - 3.5 * u, hy - 4 * u]]), "#8e5834", 2.2 * u);
      p.ell(hx, hy - 25 * u, 7.5 * u, 6.5 * u, "#9c623a", 2.2 * u);
      p.dot(hx, hy - 10 * u, 5.2 * u);
    } else if (pKind === "briefcase") {
      p.poly(rrect(hx - 22 * u, hy + 4 * u, hx + 22 * u, hy + 38 * u, 5 * u), "#6b4228", 2.6 * u);
      p.arc(hx, hy + 4 * u, 8 * u, 6 * u, 180, 360, 2.5 * u);
      p.poly(rrect(hx - 4 * u, hy + 16 * u, hx + 4 * u, hy + 22 * u, 1 * u), "#e0b44c", 1.2 * u);
      p.dot(hx, hy, 5.5 * u);
    } else if (pKind === "hammer") {
      const ang = rad(-70 + 105 * clamp(pVal, 0, 1));
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.band(Rh([[hx, hy + 12 * u], [hx, hy - 44 * u]]), "#8a5a34", 5 * u, 1.5 * u, "round");
      p.poly(Rh([[hx - 12 * u, hy - 58 * u], [hx + 20 * u, hy - 58 * u], [hx + 20 * u, hy - 42 * u], [hx - 12 * u, hy - 42 * u]]), "#7d848c", 2.2 * u);
      p.dot(hx, hy, 5.5 * u);
    }
  }
  if (prop === "shako") {
    const [hx, hy] = arms[0].pts[2];
    p.poly([[hx - 14 * u, hy + 3 * u], [hx + 14 * u, hy + 3 * u], [hx + 16 * u, hy + 30 * u], [hx - 16 * u, hy + 30 * u]], "#3a3d47", 2.2 * u);
    p.ell(hx, hy + 31 * u, 3.5 * u, 3.5 * u, "#2b7a4b", 1.5 * u);
    p.dot(hx, hy, 5.5 * u);
  }

  // ---- head: rotates with body, plus its own lagged tilt, squash, and neck bob about chin ----
  const HSq = clamp(headSquash, 0.78, 1.25);
  const H2: Blob = Math.abs(HSq - 1) > 0.002 ? { ...H, a: H.a / Math.sqrt(HSq), b: H.b * HSq } : H;
  const hxC = 300 + (headOff ? headOff[0] * u : 0);
  const hcC = chin - H2.b + (headOff ? headOff[1] * u : 0);
  const crownC = hcC - H2.b;
  const Ah = A + headTilt, [cpx, cpy] = rotAbout([300, chin], rad(A), [300, hipY]);
  p.rot = Ah ? [rad(Ah), hxC, hcC + H2.b, cpx - 300, cpy - chin] : null;
  hatBehind(p, o, H2, hxC, hcC, light, thick, ow, false);
  const hp = blobPts(hxC, hcC, H2);
  // cut-out thickness on the head as well: the dark copy sits behind the face,
  // shifted away from the key light, so the skull gets an edge instead of reading
  // as a white sticker. Same trick as the torso.
  p.path(blobPts(hxC - Math.cos(light) * 0.045 * H2.a, hcC - Math.sin(light) * 0.025 * H2.b, H2), true);
  p.g.fillStyle = mix(skin, INK, 0.42);
  p.g.fill();
  const brim = !!o.hat && o.hat !== "hair" && o.hat !== "hair_part" && o.hat !== "bonnet" && o.hat !== "conductor";
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H2.a);
  if ((brim || o.hat === "hair" || o.hat === "hair_part") && !xray) {
    p.clip(hp, () => {
      const g = p.g;
      const y0 = crownC - 4;
      const y1 = hcC - H2.b * (brim ? 0.08 : 0.22);
      const [gx0, gy0] = p.P(hxC, y0);
      const [gx1, gy1] = p.P(hxC, y1);
      const fg = g.createLinearGradient(gx0, gy0, gx1, gy1);
      fg.addColorStop(0, "rgba(26,20,34,0.30)");
      fg.addColorStop(0.55, "rgba(26,20,34,0.14)");
      fg.addColorStop(1, "rgba(26,20,34,0)");
      p.path([[hxC - H2.a * 1.1, y0], [hxC + H2.a * 1.1, y0], [hxC + H2.a * 1.1, y1], [hxC - H2.a * 1.1, y1]], true);
      g.fillStyle = fg;
      g.fill();
    });
  }
  p.rimLight(hp, skin, light, 4.8 * u, 0.94, 0.20);
  p.rimLight(hp, skin, light + Math.PI, 2.0 * u, 0.45, 0.50);
  if (o.blush && !faceTint && !xray) {
    const cg = p.g;
    for (const side of [-1, 1]) {
      const chx = hxC + (6 * facing + side * 20) * u, chy = hcC + 9 * u;
      const [gx, gy] = p.P(chx, chy);
      const gr = cg.createRadialGradient(gx, gy, 0, gx, gy, 12 * u);
      gr.addColorStop(0, "rgba(235,126,118,0.16)");
      gr.addColorStop(1, "rgba(235,126,118,0)");
      p.path(ellPts(chx, chy, 12 * u, 7.5 * u), true);
      cg.fillStyle = gr;
      cg.fill();
    }
  }
  p.inkRing(hp, ow * 1.6, thick, 0.45);
  hatOn(p, o, hp, H2, hxC, hcC, light, seed, facing, false, xray);
  if (xray) {
    p.ell(hxC, hcC - 25 * u, 24 * u, 13 * u, "#f7a4ba", 2.6 * u);
    p.arc(hxC - 9 * u, hcC - 25 * u, 9 * u, 5 * u, 190, 350, 1.8 * u, INK);
    p.arc(hxC + 7 * u, hcC - 24 * u, 8 * u, 5 * u, 10, 170, 1.8 * u, INK);
  }
  faceFront(p, hxC, hcC, W, expr, facing, look, lid, brim, skin, o.moustache, o.build === "stout", o.glasses, o.stubble, mouthOpen, eyeLook, browLift);
  p.rot = null;
  p.xform = null;
};

export type SideOpts = {
  phase?: number; expr?: Expr; mode?: "march" | "stand" | "swing" | "push"; blink?: boolean | number; stomp?: number; pose?: number;
  mouthOpen?: Viseme; faceTint?: string; stride?: number; light?: number; seed?: number; hand?: [number, number];
};

const ik = (hip: P2, ank: P2, l1: number, l2: number): P2 => {
  const dx = ank[0] - hip[0], dy = ank[1] - hip[1], d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.01);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), k = Math.atan2(dy, dx) - A;
  return [hip[0] + l1 * Math.cos(k), hip[1] + l1 * Math.sin(k)];
};

const SWING_HIP = 733;

export const bodySide = (p: Pen, o: Outfit, opts: SideOpts) => {
  const { phase = 0, expr = "neutral", mode = "march", blink = false, stomp = 1, pose = 0, mouthOpen = "auto", faceTint, stride = 1, light = DEF_LIGHT, seed = 1 } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = faceTint ?? o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H: Blob = { ...headBlob(seed, Bd.a, 1), asym: 0.12, rot: rad(3 + 3 * (rnd(seed, 7) - 0.5)) };
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, sole = 975, ankY = sole - 4 * u;
  const thick = thickAngle(light), ow = 5 * u;
  const legLen = (Bd.legs + 0.12) * HH - 4 * u, l1 = legLen / 2, l2 = legLen / 2;
  const nearCol = mix(o.pants, INK, 0.55), farCol = mix(o.pants, INK, 0.75), footCol = o.boots;
  type LegS = { ank: P2; pitch: number; near: boolean };
  const legs: LegS[] = [];
  let hipY = ankY - legLen * 0.995, lean = 0, nearFwd = 0;
  if (mode === "march") {
    const S = 370 * stride, liftH = Math.max(22, 40 + 70 * (stomp - 1));
    const st = (ph: number) => {
      const c = (((phase + ph) % 1) + 1) % 1;
      if (c < 0.5) { const s = c / 0.5; return { x: S / 2 - S * s, h: 0, stance: true, s }; }
      const s = (c - 0.5) / 0.5;
      return { x: -S / 2 + S * s - (S / Math.PI) * Math.sin(2 * Math.PI * s), h: liftH * Math.sin(Math.PI * s), stance: false, s };
    };
    const nL = st(0), fL = st(0.5), stance = nL.stance ? nL : fL;
    const Leff = legLen * (1 - 0.035 * Math.sin(Math.PI * stance.s));
    hipY = ankY - Math.sqrt(Math.max(1, Leff * Leff - stance.x * stance.x));
    for (const [L, near] of [[fL, false], [nL, true]] as const)
      legs.push({ ank: [300 + L.x, ankY - L.h], pitch: L.stance ? 0 : rad(35 * Math.sin(Math.PI * L.s) * (1 - 1.6 * L.s)), near });
    lean = 4 + 3 * Math.cos(2 * two * phase);
    nearFwd = nL.x / (S / 2);
  } else if (mode === "push") {
    hipY = ankY - 0.87 * legLen;
    legs.push({ ank: [300 - 0.5 * legLen, ankY], pitch: rad(-8), near: false }, { ank: [300 + 0.32 * legLen, ankY], pitch: 0, near: true });
    lean = 14 * pose;
  } else if (mode === "swing") {
    hipY = SWING_HIP;
    const a = rad(60 * pose);
    for (const [dx, near] of [[-6, false], [0, true]] as const) {
      const knee: P2 = [300 + l1 * 0.98 + dx * u, hipY + 6 * u];
      legs.push({ ank: [knee[0] + l2 * Math.sin(a), knee[1] + l2 * Math.cos(a)], pitch: -a * 0.5, near });
    }
  } else {
    legs.push({ ank: [300 - 4 * u, ankY], pitch: 0, near: false }, { ank: [300 + 4 * u, ankY], pitch: 0, near: true });
  }
  const torsoBot = hipY + 0.12 * HH, chin = torsoBot - Bd.torso * HH, hc = chin - H.b, crown = hc - H.b, hip: P2 = [300, hipY];
  p.rot = null;
  for (const L of legs) {
    const knee = mode === "swing" ? ([300 + l1 * 0.98 + (L.near ? 0 : -6 * u), hipY + 6 * u] as P2) : ik(hip, L.ank, l1, l2);
    const hp0: P2 = [300 + (L.near ? 0 : -5 * u), hipY];
    p.stroke([hp0, knee, L.ank], 5.8 * u, L.near ? nearCol : farCol);
    const c = Math.cos(L.pitch), s = Math.sin(L.pitch);
    footStroke(p, [L.ank[0] - 3 * u * c, L.ank[1] - 3 * u * s], [L.ank[0] + 13 * u * c, L.ank[1] + 13 * u * s + 0.5 * u],
      7.5 * u, L.near ? footCol : footCol === INK ? INK : shade(footCol, 0.82));
  }
  p.rot = lean ? [rad(lean), 300, hipY] : null;
  const T: Blob = {
    a: (o.build === "stout" ? 0.36 : 0.31) * W, b: 0.5 * (torsoBot - (chin - 0.25 * HH)), nTop: 2.2, nBot: 2.5,
    egg: 0.1, asym: 0.06, rot: 0, noise: 0.006, seed: seed + 7,
  };
  const tcx = 300 + 2 * u, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const armCol = mix(o.jacket, INK, 0.2), farArm = mix(o.jacket, INK, 0.36);
  const S: P2 = [tcx + 0.05 * T.a, chin + 0.14 * HH], aLen = 0.95 * HH;
  const swingArm = (ang: number): [P2, P2, P2] => {
    const e: P2 = [S[0] + Math.sin(ang) * aLen * 0.5, S[1] + Math.cos(ang) * aLen * 0.5], a2 = ang + rad(16) * Math.sign(ang || 1);
    return [S, e, [e[0] + Math.sin(a2) * aLen * 0.5, e[1] + Math.cos(a2) * aLen * 0.5]];
  };
  const rifle = !!o.rifle && (mode === "march" || mode === "stand");
  const B0: P2 = [tcx + 0.72 * T.a, chin + 0.58 * HH], B1: P2 = [tcx - 0.95 * T.a - 22 * u, crown - 0.4 * HH];
  let near: [P2, P2, P2], far: [P2, P2, P2] | null;
  if (mode === "swing") { near = [S, [S[0] + 12 * u, S[1] - 0.16 * HH], [300 + 6 * u, chin - 0.3 * HH]]; far = [S, [S[0] + 8 * u, S[1] - 0.18 * HH], [300 + 2 * u, chin - 0.36 * HH]]; }
  else if (mode === "push") {
    const reach = 0.55 * HH + 0.45 * HH * pose;
    let hN: P2 = [S[0] + reach, S[1] + 0.06 * HH];
    if (opts.hand) {
      const th = -rad(lean), dx = opts.hand[0] - 300, dy = opts.hand[1] - hipY;
      const tg: P2 = [300 + dx * Math.cos(th) - dy * Math.sin(th), hipY + dx * Math.sin(th) + dy * Math.cos(th)];
      hN = [hN[0] + (tg[0] - hN[0]) * pose, hN[1] + (tg[1] - hN[1]) * pose];
    }
    near = [S, [(S[0] + hN[0]) / 2, (S[1] + hN[1]) / 2 + 0.06 * HH], hN];
    far = [S, [(S[0] + hN[0]) / 2 - 4 * u, (S[1] + hN[1]) / 2 - 0.02 * HH], [hN[0] - 6 * u, hN[1] - 0.08 * HH]];
  } else if (rifle) { near = [S, [S[0] - 4 * u, S[1] + 0.42 * HH], B0]; far = mode === "march" ? swingArm(rad(30) * nearFwd) : swingArm(0); }
  else { near = swingArm(rad(-30) * nearFwd); far = mode === "march" ? swingArm(rad(30) * nearFwd) : null; }
  if (far) { p.stroke(curve(far[0], far[1], far[2]), 5.8 * u, farArm); p.dot(far[2][0], far[2][1], 5.5 * u); }
  p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
  p.clip(tp, () => {
    if (o.belt) p.band([[tcx - 0.65 * T.a, chin - 0.05 * HH], [tcx + 0.75 * T.a, torsoBot - 0.1 * HH]], o.belt!, 5.5 * u, 1.8 * u);
    if (o.sash) p.band([[tcx - 1.3 * T.a, torsoBot - 0.32 * HH], [tcx + 1.3 * T.a, torsoBot - 0.32 * HH]], o.sash, 0.13 * HH, 1.8 * u);
    if (!o.dress) for (let i = 0; i < 3; i++) { const y = chin + 0.16 * HH + i * 0.24 * HH; p.dot(tcx + 0.8 * T.a, y, 3 * u, INK); p.dot(tcx + 0.8 * T.a, y, 2.2 * u, o.buttons ?? shade(o.jacket, 0.7)); }
  });
  p.inkRing(tp, ow, thick);
  if (rifle) {
    p.band([B0, B1], "#7a4b2a", 5 * u, 1.5 * u, "round");
    p.band([lerp2(B0, B1, 0.6), B1], "#8d949c", 2.4 * u, 1.2 * u, "round");
  }
  p.stroke(curve(near[0], near[1], near[2]), 5.8 * u, armCol);
  p.ell(near[2][0], near[2][1], 12 * u, 12 * u, skin, 2.4 * u);
  const hx = 300 + 4 * u;
  hatBehind(p, o, H, hx, hc, light, thick, ow, true);
  const hp = blobPts(hx, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow * 1.6, thick, 0.45);
  hatOn(p, o, hp, H, hx, hc, light, seed, 1, true);
  const brim = !!o.hat && o.hat !== "hair" && o.hat !== "bonnet" && o.hat !== "cap";
  faceSide(p, hx, hc, W, expr, lid, brim, skin, o.moustache, o.build === "stout", mouthOpen);
  p.rot = null;
};

export const swingKid = (p: Pen, o: Outfit, kick: number, expr: Expr, light = DEF_LIGHT, blink: number = 0) => {
  const rope = 1830, k = 1.1, HH = 2 * headBlob(5, BUILD[o.build ?? "adult"].a, 1).b;
  const seat = rope + 18, x0 = 150, x1 = 550;
  p.line([[350, 20], [x0 + 16, seat + 4]], "#a07a4c", 10);
  p.poly(rrect(x0, seat, x1, seat + 36, 10), "#b5653f", 9);
  const g = p.g;
  g.save();
  g.translate(350 - 300 * k, rope + 18 - (SWING_HIP + 0.12 * HH) * k);
  g.scale(k, k);
  bodySide(new Pen(g), o, { expr, mode: "swing", pose: kick, light, seed: 5, blink });
  g.restore();
  p.line([[350, 20], [x1 - 16, seat + 4]], "#a07a4c", 10);
};

// ---------------- effects ----------------
export const fxNote = (p: Pen, kind: number, col = "#1f2a44") => {
  p.ell(70, 200, 46, 34, col, 8, 0, 360, -20);
  p.stroke([[110, 190], [110, 40]], 14);
  if (kind === 0) p.poly([[110, 40], [170, 70], [170, 110], [110, 82]], col, 8);
  else {
    p.ell(150, 170, 40, 30, col, 8, 0, 360, -20);
    p.stroke([[186, 160], [186, 20]], 14);
    p.poly([[110, 40], [186, 20], [186, 50], [110, 70]], col, 8);
  }
};

export const fxBurst = (p: Pen, t: number, col = "#fff3b0", rays = 10, r0 = 40, r1 = 230) => {
  const c = 250, e = 1 - (1 - t) ** 3;
  for (let i = 0; i < rays; i++) {
    const a = rad((i * 360) / rays + 7 * (i % 2)), ra = r0 + (r1 - r0) * e * (0.75 + 0.25 * (i % 2));
    p.poly([[c + r0 * 0.5 * Math.cos(a + 0.18), c + r0 * 0.5 * Math.sin(a + 0.18)], [c + ra * Math.cos(a), c + ra * Math.sin(a)],
      [c + r0 * 0.5 * Math.cos(a - 0.18), c + r0 * 0.5 * Math.sin(a - 0.18)]], col, Math.max(3, 8 * (1 - t)));
  }
  if (t < 0.5) p.ell(c, c, r0 * (1.4 - t), r0 * (1.4 - t), WHITE, 8);
};

export const fxSplash = (p: Pen, t: number) => {
  const c = 400, size = 800, rise = Math.sin(Math.min(1, t * 1.3) * Math.PI);
  const blue = "#bfe8ff", deep = "#6cc0f0";
  if (rise > 0.02) {
    const pts: P2[] = [];
    for (let i = 0; i < 19; i++) {
      const h = (i % 2 ? 260 : 130) * rise * (0.7 + 0.3 * Math.sin(i * 1.7));
      pts.push([c - 330 + (660 * i) / 18, size - 120 - h]);
    }
    p.poly([...pts, [c + 330, size - 90], [c - 330, size - 90]], blue, 10);
    p.ell(c, size - 100, 360, 46, deep, 10);
  }
  for (let i = 0; i < 8; i++) {
    const a = rad(200 + i * 18), d = 120 + 380 * t, y = size - 160 + d * Math.sin(a) + 520 * t * t, r = 26 * (1 - t) + 6;
    if (t > 0.08 && y < size - 40) p.ell(c + d * Math.cos(a), y, r, r * 1.25, blue, 7);
  }
};

export const fxPuff = (p: Pen, t: number) => {
  for (let i = 0; i < 5; i++) {
    const a = rad(160 + i * 55), d = 40 + 70 * t, r = (34 + 20 * (i % 2)) * (1 - 0.6 * t);
    p.ell(150 + d * Math.cos(a), 180 + d * 0.45 * Math.sin(a), r, r * 0.8, `rgba(238,225,205,${(1 - t).toFixed(3)})`, 0);
  }
};

export const fxStars = (p: Pen, t: number) => {
  for (let i = 0; i < 4; i++) {
    const a = t * Math.PI * 2 + (i * Math.PI) / 2, x = 210 + 150 * Math.cos(a), y = 110 + 40 * Math.sin(a), pts: P2[] = [];
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 14 : 34, b = rad(k * 36 - 90); pts.push([x + r * Math.cos(b), y + r * Math.sin(b)]); }
    p.poly(pts, "#ffd84a", 6);
  }
};

export const fxCreak = (p: Pen, t: number) => {
  const j = 8 * Math.sin(t * Math.PI * 2);
  for (const a of [-30, 0, 30]) {
    const b = rad(a - 90);
    p.stroke([[150 + 70 * Math.cos(b) + j, 230 + 70 * Math.sin(b)], [150 + 100 * Math.cos(b) + 10 + j, 230 + 100 * Math.sin(b)],
      [150 + 130 * Math.cos(b) + j, 230 + 130 * Math.sin(b)]], 10);
  }
};

export const fxRing = (p: Pen, t: number) => {
  const g = p.g;
  for (let k = 0; k < 3; k++) {
    const u = t - k * 0.22;
    if (u <= 0 || u >= 1) continue;
    g.beginPath(); g.ellipse(300, 300, 60 + 230 * u, 60 + 230 * u, 0, 0, Math.PI * 2);
    g.strokeStyle = k === 0 ? "#f6fcff" : "#cfe8fa"; g.lineWidth = 9 * (1 - u) + 3; g.stroke();
  }
};

export const fxSign = (p: Pen) => {
  const g = p.g, RED = "#d42f2f";
  p.poly(rrect(14, 14, 686, 506, 40), "#f6ecd2", 0);
  p.poly(rrect(14, 14, 686, 506, 40), null, 14);
  p.poly(rrect(70, 352, 630, 384, 8), "#8a5a3a", 9);
  g.beginPath(); g.moveTo(112, 470); g.quadraticCurveTo(350, 300, 588, 470);
  g.strokeStyle = INK; g.lineWidth = 16; g.lineCap = "round"; g.stroke();
  for (const x of [88, 612]) p.poly(rrect(x - 16, 384, x + 16, 470, 4), "#8a5a3a", 9);
  for (const x of [150, 278, 406, 534]) {
    p.poly(rrect(x - 30, 150, x + 30, 214, 14), "#357650", 9);
    p.stroke([[x - 8, 210], [x + 34, 262], [x + 46, 338]], 15, INK);
    p.stroke([[x + 6, 210], [x - 12, 274], [x - 36, 336]], 15, INK);
    p.poly(rrect(x + 30, 330, x + 74, 350, 9), INK, 0);
    p.poly(rrect(x - 52, 328, x - 8, 348, 9), INK, 0);
  }
  for (const [a, b] of [[[96, 70], [604, 452]], [[604, 70], [96, 452]]] as [[number, number], [number, number]][]) {
    p.stroke([a, b], 58, "#ffffff");
    p.stroke([a, b], 42, RED);
  }
};

export const fxCloud = (p: Pen, seed: number) => {
  const blobs: [number, number, number][] = [[150, 190, 80], [250, 150, 105], [360, 160, 95], [450, 195, 70], [300, 210, 90]];
  for (const [x, y, r] of blobs) p.ell(x + ((seed * 37) % 20) - 10, y, r, r * 0.8, "#ffffff", 0);
  p.ell(300, 235, 230, 40, "#ffffff", 0);
};

export const fxShadow = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 256);
  g.save(); g.filter = "blur(9px)";
  const lg = g.createLinearGradient(0, 205, 0, 22);
  lg.addColorStop(0, mix(col, WHITE, 0.08)); lg.addColorStop(0.55, mix(col, WHITE, 0.3)); lg.addColorStop(1, mix(col, WHITE, 0.85));
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(40, 205); g.bezierCurveTo(36, 120, 46, 50, 64, 30); g.bezierCurveTo(82, 50, 92, 120, 88, 205); g.closePath(); g.fill();
  g.fillStyle = col; g.beginPath(); g.ellipse(64, 205, 30, 17, 0, 0, Math.PI * 2); g.fill();
  g.restore();
};

export const fxContact = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.32, 0.02], [0.5, 0.22], [0.66, 0.58], [0.82, 0.88], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

export const fxPlank = (p: Pen) => {
  p.poly(rrect(14, 30, 306, 78, 10), "#a8744a", 9);
  p.line([[40, 46], [150, 44], [270, 50]], "#7d5234", 4);
  p.line([[60, 62], [200, 64], [284, 60]], "#7d5234", 4);
  p.dot(36, 54, 5, INK); p.dot(284, 54, 5, INK);
};

export const fxDrum = (p: Pen) => {
  p.poly(rrect(40, 70, 220, 190, 16), "#f1ece0", 9);
  p.poly(rrect(32, 58, 228, 86, 12), "#c9373a", 8);
  p.poly(rrect(32, 176, 228, 204, 12), "#c9373a", 8);
  p.line([[52, 88], [82, 172], [112, 88], [142, 172], [172, 88], [202, 172]], INK, 6);
  p.ell(130, 58, 98, 18, "#f7f3ea", 8);
};

export const fxBlob = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  const dark = mix(col, "#000000", 0.52);
  for (const [r, k] of [[0, 0], [0.42, 0], [0.6, 0.16], [0.74, 0.42], [0.86, 0.72], [0.95, 0.92], [1, 1]] as const) gr.addColorStop(r, mix(dark, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

export const fxSparkles = (p: Pen, t: number, col = "#ffe44d") => {
  const pts: [number, number, number][] = [
    [96, 175, 24], [150, 82, 16], [365, 76, 22], [412, 168, 18],
  ];
  for (let i = 0; i < pts.length; i++) {
    const [cx, cy, baseR] = pts[i];
    const pulse = 0.7 + 0.42 * Math.sin(t * Math.PI * 2 + i * 1.4);
    const R = baseR * pulse, r = R * 0.28;
    const star: P2[] = [
      [cx, cy - R], [cx + r, cy - r], [cx + R, cy], [cx + r, cy + r],
      [cx, cy + R], [cx - r, cy + r], [cx - R, cy], [cx - r, cy - r],
    ];
    p.poly(star, col, 4.5);
  }
};

export const fxWhisperTag = (p: Pen, text: string, col = INK) => {
  const g = p.g;
  g.save();
  g.translate(160, 84);
  g.rotate(-0.12);
  g.font = "900 62px 'Trebuchet MS', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 11;
  g.strokeStyle = WHITE;
  g.lineJoin = "round";
  g.strokeText(text, 0, 0);
  g.fillStyle = col;
  g.fillText(text, 0, 0);
  g.restore();
};

/** Twin comic white steam puffs shooting from ears/hat (signature @RicksClips3000 rage gag). */
export const fxHatSteam = (p: Pen, ph: number) => {
  const drift = Math.sin(ph * Math.PI * 2) * 14;
  for (const s of [-1, 1]) {
    const cx = 250 + s * (126 + Math.abs(drift) * 0.8), cy = 128 - ph * 18;
    const blobs: [number, number, number][] = [
      [cx - s * 28, cy + 8, 22],
      [cx, cy, 32],
      [cx + s * 28, cy - 10, 26],
      [cx + s * 46, cy - 28, 16],
    ];
    for (const [bx, by, r] of blobs) p.ell(bx, by, r * 1.15, r * 0.92, WHITE, 5.5);
    for (const [bx, by, r] of blobs.slice(0, 3)) p.ell(bx, by, r * 0.95, r * 0.72, "#f2f5fb", 0);
  }
};

/** Radiating action speed lines / impact focus frame overlay. */
export const fxSpeedLines = (p: Pen, ph: number, col = "#fff4c2", count = 14) => {
  const cx = 250, cy = 250;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + ph * 0.35;
    const r0 = 115 + (i % 3) * 26;
    const r1 = 235;
    p.stroke(
      [[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]],
      4 + (i % 2) * 3,
      col
    );
  }
};

/** Glowing cartoon epiphany lightbulb + rays popping above character head. */
export const fxIdeaBulb = (p: Pen, ph: number) => {
  const cx = 250, cy = 195, pulse = 0.88 + 0.14 * Math.sin(ph * Math.PI * 2);
  const r = 64 * pulse;
  p.ell(cx, cy, r * 1.45, r * 1.45, "rgba(255,228,77,0.34)", 0);
  p.ell(cx, cy, r, r * 1.08, "#ffe855", 9);
  p.poly([[cx - 28, cy + r * 0.82], [cx + 28, cy + r * 0.82], [cx + 22, cy + r * 1.28], [cx - 22, cy + r * 1.28]], "#949ca8", 7);
  p.stroke([[cx - 18, cy + 8], [cx, cy - 20], [cx + 18, cy + 8]], 6, "#ffffff");
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI + (i / 7) * Math.PI;
    p.stroke([[cx + Math.cos(a) * (r + 22), cy + Math.sin(a) * (r + 22)], [cx + Math.cos(a) * (r + 56), cy + Math.sin(a) * (r + 56)]], 8, "#ffe44d");
  }
};

/** Radiating crimson phone-ring arcs & shock punctuation. */
export const fxPhoneRing = (p: Pen, ph: number) => {
  const cx = 250, cy = 180;
  for (let i = 0; i < 3; i++) {
    const radOut = 64 + i * 38 + ((ph * 32) % 30);
    p.arc(cx, cy, radOut, radOut * 0.82, 200, 340, 12, "#ff5544");
  }
};
