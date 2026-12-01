#!/usr/bin/env node
/**
 * compile-plan.mjs — the guard rail between an LLM script and the renderer.
 *
 *   node scripts/compile-plan.mjs                # plan.json + words.json -> public/story.json
 *   node scripts/compile-plan.mjs --dry          # print the resolved shot table, write nothing
 *   node scripts/compile-plan.mjs --estimate     # ignore words.json (no audio yet) and estimate timing
 *
 * Design rule: this file NEVER throws on bad creative input. Every unknown value is
 * mapped to the closest known equivalent and reported as a warning. Only truly
 * unusable input (no shots with text) is a hard error. The renderer therefore only
 * ever sees the strict IR in src/scene/types.ts.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const PLAN = process.env.PLAN_PATH || path.join(ROOT, "public", "plan.json");
const WORDS = process.env.WORDS_PATH || path.join(ROOT, "public", "audio", "words.json");
const OUT = path.join(ROOT, "public", "story.json");

const args = process.argv.slice(2);
const DRY = args.includes("--dry");
const ESTIMATE = args.includes("--estimate") || !fs.existsSync(WORDS);

/* ------------------------------------------------------------------ vocabulary */

export const SETS = {
  rails: {
    aliases: ["track", "railway", "railroad", "train", "tracks", "railtrack", "line"],
    stage: { x: 0, z: 0 },
  },
  canyon: {
    aliases: ["bridge", "trestle", "gorge", "chasm", "cliff", "abyss", "river"],
    stage: { x: 0, z: 0 },
  },
  tunnel: {
    aliases: ["mine", "cave", "boring", "mountain", "tunnels"],
    stage: { x: 0, z: 0 },
  },
  station: {
    aliases: ["platform", "depot", "stop", "waiting", "terminal"],
    stage: { x: 0, z: 0 },
  },
  office: {
    aliases: ["desk", "study", "interior", "room", "meeting", "hq", "lantern", "lamp"],
    stage: { x: 0, z: 0 },
  },
  street: {
    aliases: ["town", "village", "mainstreet", "city", "saloon", "western", "shop"],
    stage: { x: 0, z: 0 },
  },
  boardroom: {
    aliases: ["board", "table", "shareholders", "banner", "conference", "cartel", "deal"],
    stage: { x: 0, z: 0 },
  },
  aerial: {
    aliases: ["topdown", "map", "drone", "birdseye", "overview", "wide", "valley"],
    stage: { x: 0, z: 0 },
  },
  desert: {
    aliases: ["dune", "sand", "mesa", "wasteland", "plain", "prairie", "field"],
    stage: { x: 0, z: 0 },
  },
};

export const CAMERAS = {
  "low-push": ["push", "dolly", "slowpush", "tracking", "approach", "low"],
  establish: ["wide", "establishing", "extreme-wide", "pullback", "reveal"],
  profile: ["side", "truck", "lateral", "sideways", "pan"],
  tele: ["telephoto", "zoom", "compress", "long-lens", "snap"],
  crane: ["rise", "craneup", "tilt", "up", "lift"],
  orbit: ["arc", "circle", "around", "orbit-left", "orbit-right"],
  topdown: ["overhead", "bird", "down", "plan"],
  dutch: ["tilted", "canted", "dutch-angle", "tilt"],
  closeup: ["ecu", "close", "face", "tight", "cu"],
  whip: ["whip-pan", "fast", "swipe", "snap-pan"],
  static: ["locked", "still", "hold", "fix"],
};

export const ACTS = {
  stand: ["idle", "wait", "still", "neutral", "hold", "look"],
  walk: ["march", "stride", "trail", "move", "enter", "stroll"],
  run: ["sprint", "rush", "flee", "chase", "hurry"],
  point: ["aim", "show", "indicate", "gesture", "direct", "present"],
  hip: ["hands-on-hips", "confident", "boss", "stance", "proud"],
  wave: ["hello", "greet", "salute", "bye"],
  shrug: ["confused", "idk", "shrugs", "unsure"],
  think: ["ponder", "consider", "hmm", "wonder"],
  read: ["newspaper", "paper", "document", "letter", "contract", "book"],
  raise: ["cheer", "celebrate", "victory", "arms-up", "win"],
  cheer: ["celebrate", "hooray", "applause", "happy"],
  slump: ["defeat", "sad", "tired", "collapse", "ruin"],
};

export const EXPRS = [
  "neutral", "stern", "grin", "laugh", "whistle", "nervous", "shock", "relief",
  "dazed", "pained", "smile", "smug", "wink", "furious", "tired", "smile_closed",
];

export const OUTFITS = [
  "railman", "boss", "officer", "worker", "financier", "newsboy", "lady",
  "hermit", "engineer", "townsfolk", "crowd", "kid", "soldier", "mayor",
];

const LIGHTS = {
  day: ["sunny", "noon", "blue", "bright", "morning", "clear"],
  golden: ["sunset", "dusk", "dawn", "sunrise", "warm", "evening", "goldenhour"],
  interior: ["inside", "indoor", "lamp", "room", "office", "candle"],
  night: ["moon", "nighttime", "dark", "midnight", "stars"],
};

const SET_OF_LIGHT = { interior: ["office", "boardroom"] };

// walking surface height per set (platforms, ballast, boardwalks are raised)
const STAGE_Y = { rails: 0.16, canyon: 0.18, tunnel: 0.16, station: 0.44, office: 0, street: 0.3, boardroom: 0, aerial: 0.1, desert: 0.02 };

const GEO = {
  // stage anchors per set — where a cast member stands for each "at" keyword.
  // y is the walking surface, z negative = further from camera by default framing.
  anchors: {
    rails: {
      center: [0, 0, 0], left: [-1.55, 0, 0.35], right: [1.55, 0, 0.35],
      "far-left": [-2.9, 0, -1.4], "far-right": [2.9, 0, -1.4], behind: [0, 0, -3.2],
      front: [0, 0, 1.9],
    },
    canyon: {
      center: [0, 0, 0], left: [-1.35, 0, 0.5], right: [1.35, 0, 0.5],
      "far-left": [-2.6, 0, -1.6], "far-right": [2.6, 0, -1.6], behind: [0, 0, -3.4],
      front: [0, 0, 1.7],
    },
    tunnel: {
      center: [0, 0, 0], left: [-1.2, 0, 0.4], right: [1.2, 0, 0.4],
      "far-left": [-2.2, 0, -1.2], "far-right": [2.2, 0, -1.2], behind: [0, 0, -2.8],
      front: [0, 0, 1.6],
    },
    station: {
      center: [0, 0, 0], left: [-1.7, 0, 0.4], right: [1.7, 0, 0.4],
      "far-left": [-3.2, 0, -1.6], "far-right": [3.2, 0, -1.6], behind: [0, 0, -3.6],
      front: [0, 0, 2.1],
    },
    office: {
      center: [0, 0, 0], left: [-1.3, 0, 0.6], right: [1.3, 0, 0.6],
      "far-left": [-2.4, 0, -1.0], "far-right": [2.4, 0, -1.0], behind: [0, 0, -2.4],
      front: [0, 0, 1.4],
    },
    street: {
      center: [0, 0, 0], left: [-2.0, 0, 0.6], right: [2.0, 0, 0.6],
      "far-left": [-3.6, 0, -2.0], "far-right": [3.6, 0, -2.0], behind: [0, 0, -4.0],
      front: [0, 0, 2.2],
    },
    boardroom: {
      // the table runs z -8 .. 0.2, so people stand BEHIND it, facing the camera
      center: [0, 0, -9.4], left: [-2.6, 0, -9.2], right: [2.6, 0, -9.2],
      "far-left": [-3.8, 0, -10.6], "far-right": [3.8, 0, -10.6], behind: [0, 0, -11.4],
      front: [0, 0, -7.0],
    },
    aerial: {
      center: [0, 0.02, 0], left: [-2.6, 0.02, 0.8], right: [2.6, 0.02, 0.8],
      "far-left": [-4.6, 0.02, -2.2], "far-right": [4.6, 0.02, -2.2], behind: [0, 0.02, -5.0],
      front: [0, 0.02, 2.8],
    },
    desert: {
      center: [0, 0, 0], left: [-2.0, 0, 0.5], right: [2.0, 0, 0.5],
      "far-left": [-3.6, 0, -2.0], "far-right": [3.6, 0, -2.0], behind: [0, 0, -4.5],
      front: [0, 0, 2.4],
    },
  },
};

/* -------------------------------------------------------------------- utilities */

const R = (() => {
  // deterministic hash rng — every build from the same plan is bit-identical
  let s = 0x9e3779b9;
  const hash = (str) => {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  };
  return {
    seed(str) {
      s = hash(str) || 7;
    },
    next() {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length) % list.length];
    },
    range(a, b) {
      return a + (b - a) * this.next();
    },
  };
})();

const warn = [];
const W = (msg) => warn.push(msg);
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

const matchVocab = (table, raw, fallback) => {
  if (raw == null || raw === "") return fallback;
  const key = norm(raw);
  if (table[key]) return key;
  // longest alias wins, and short aliases ("up", "cu") may only match exactly —
  // otherwise "extreme close up" would be captured by "crane up".
  const pairs = Object.entries(table).flatMap(([k, alts]) => (alts || []).map((a) => [k, norm(a)]));
  pairs.sort((a, b) => b[1].length - a[1].length);
  for (const [k, a] of pairs) {
    if (a.length >= 4 && key.includes(a)) return k;
    if (key.length >= 4 && a.includes(key)) return k;
  }
  for (const [k, a] of pairs) {
    if (a.length >= 5 && (key.startsWith(a) || a.startsWith(key))) return k;
  }
  return fallback;
};

const SET_KEY_INDEX = Object.fromEntries(Object.entries(SETS).flatMap(([k, v]) => [[k, k], ...v.aliases.map((a) => [norm(a), k])]));

const resolveSet = (raw, fallback = "rails") => {
  if (raw == null) return fallback;
  const key = norm(raw);
  if (SET_KEY_INDEX[key]) return SET_KEY_INDEX[key];
  for (const [alias, set] of Object.entries(SET_KEY_INDEX)) {
    if (key.includes(alias) || alias.includes(key)) return set;
  }
  W(`unknown set "${raw}" -> ${fallback}`);
  return fallback;
};

const resolveCamera = (raw, fallback = "low-push") => {
  const table = Object.fromEntries(Object.entries(CAMERAS).map(([k, v]) => [k, v]));
  const r = matchVocab(table, raw, fallback);
  if (r === fallback && raw && norm(raw) !== norm(fallback)) W(`unknown camera "${raw}" -> ${fallback}`);
  return r;
};

const resolveLight = (raw, fallback = "day") => {
  const r = matchVocab(LIGHTS, raw, fallback);
  if (r === fallback && raw && norm(raw) !== norm(fallback) && !norm(raw).includes(fallback)) W(`unknown light "${raw}" -> ${fallback}`);
  return r;
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const round = (x) => Math.round(x);

/* ---------------------------------------------------------------- plan loading */

if (!fs.existsSync(PLAN)) {
  console.error(`[compile] missing plan: ${path.relative(ROOT, PLAN)}`);
  process.exit(2);
}

let planRaw;
try {
  planRaw = JSON.parse(fs.readFileSync(PLAN, "utf8"));
} catch (e) {
  console.error(`[compile] plan.json is not valid JSON: ${e.message}`);
  process.exit(2);
}

// Tolerate the two most common LLM shapes: a bare array of shots, or {script: [...]}
let plan = planRaw;
if (Array.isArray(planRaw)) plan = { shots: planRaw };
if (!Array.isArray(plan.shots) && Array.isArray(plan.script)) plan.shots = plan.script;
if (!Array.isArray(plan.shots) && Array.isArray(plan.scenes)) plan.shots = plan.scenes;
if (!Array.isArray(plan.shots)) {
  console.error(`[compile] plan.json has no "shots" array. See examples/plan.example.json`);
  process.exit(2);
}

const fps = clamp(Number(plan.fps) || 30, 24, 60);
const width = clamp(Number(plan.width) || 720, 480, 2160);
const height = clamp(Number(plan.height) || 1280, 480, 3840);
const RAW = plan.shots.filter((s) => s && typeof s === "object");

/* -------------------------------------------------------------- character book */

const rawChars = Array.isArray(plan.characters) ? plan.characters : [];
const characters = new Map();
rawChars.forEach((c, i) => {
  if (!c || typeof c !== "object") return;
  const id = String(c.id || c.name || `char${i + 1}`).toLowerCase().replace(/[^a-z0-9_-]/g, "");
  if (!id) return;
  const outfit = OUTFITS.includes(norm(c.outfit || c.look || c.role)) ? norm(c.outfit || c.look || c.role) : "railman";
  if (c.outfit && !OUTFITS.includes(norm(c.outfit))) W(`character "${id}": unknown outfit "${c.outfit}" -> railman`);
  const expr = EXPRS.includes(norm(c.expr || c.face || c.expression)) ? norm(c.expr || c.face || c.expression) : "neutral";
  characters.set(id, {
    id,
    outfit,
    expr,
    hat: c.hat ? String(c.hat).toLowerCase() : null,
    skin: clamp(Number(c.skin) || 0, 0, 3),
    scale: clamp(Number(c.scale) || 1, 0.6, 1.6),
    voice: c.voice ? String(c.voice) : "default",
  });
});

// Auto-register any cast id used in shots but never declared.
for (const s of RAW) {
  const cast = Array.isArray(s.cast) ? s.cast : Array.isArray(s.characters) ? s.characters : [];
  for (const c of cast) {
    const id = String(typeof c === "string" ? c : c?.id ?? c?.who ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (id && !characters.has(id)) {
      characters.set(id, { id, outfit: "railman", expr: "neutral", hat: null, skin: 0, scale: 1, voice: "default" });
      W(`undeclared character "${id}" -> railman defaults`);
    }
  }
}
const firstChar = [...characters.keys()][0] ?? "narrator";

/* ------------------------------------------------------------- audio word times */

let wordsDoc = null;
if (!ESTIMATE && fs.existsSync(WORDS)) {
  try {
    wordsDoc = JSON.parse(fs.readFileSync(WORDS, "utf8"));
  } catch {
    W("words.json unreadable — falling back to estimated timing");
  }
}
const lineTimes = (i) => {
  if (!wordsDoc?.lines) return null;
  const l = wordsDoc.lines[String(i)] || wordsDoc.lines[`shot${i}`] || wordsDoc.lines[`shot_${i}`];
  if (!l) return null;
  return { s: Number(l.s), e: Number(l.e) };
};

/* ---------------------------------------------------------------- shots resolve */

const shots = [];
let cursor = 0;
const LEAD_IN = 0.35; // seconds of silence before the first line

RAW.forEach((raw, idx) => {
  const text = String(raw.text ?? raw.narration ?? raw.line ?? raw.voiceover ?? "").trim();
  if (!text) {
    W(`shot ${idx + 1} has no narration text -> skipped`);
    return;
  }
  const id = shots.length + 1;

  let set = resolveSet(raw.set ?? raw.location ?? raw.scene ?? raw.background, raw.set ? "rails" : "rails");
  let light = resolveLight(raw.light ?? raw.time ?? raw.mood ?? plan.look?.time ?? (plan.style?.light), "day");
  // An interior set defaults to interior light only when the plan did not ask for something else.
  const wantsInterior = SET_OF_LIGHT.interior.includes(set);
  if (wantsInterior && !raw.light && !raw.time) light = "interior";
  if (light === "interior" && !wantsInterior && !SET_OF_LIGHT.interior.includes(set)) {
    // interior lighting only reads correctly inside; push those shots to the interiors
    if (idx % 3 === 1) set = "office";
  }

  const camera = resolveCamera(raw.camera ?? raw.shot ?? raw.angle ?? raw.cam, "low-push");

  // timing
  const t = lineTimes(id);
  const estWords = Math.max(1, text.split(/\s+/).length);
  let dur;
  let lineStart;
  if (t && t.e > t.s) {
    lineStart = t.s + (idx === 0 ? LEAD_IN : 0);
    dur = t.e - t.s + 1.15; // a longer tail: every shot holds after its last syllable
  } else {
    dur = clamp(estWords / 3.5, 1.4, 7.5) + 0.45;
    lineStart = cursor + (idx === 0 ? LEAD_IN : 0.12);
  }
  const a = round((idx === 0 ? lineStart : Math.max(cursor, lineStart)) * fps);
  const b = Math.max(a + Math.round(0.8 * fps), round(a + dur * fps));
  cursor = b / fps;

  // cast
  const castRaw = Array.isArray(raw.cast) ? raw.cast : Array.isArray(raw.characters) ? raw.characters : raw.who ? [raw.who] : [];
  const anchors = GEO.anchors[set];
  const used = new Set();
  const cast = [];
  if (castRaw.length === 0 && characters.size > 0) castRaw.push({ id: firstChar, at: "center", act: "stand" });

  castRaw.forEach((entry, ci) => {
    const obj = typeof entry === "string" ? { id: entry } : entry || {};
    let who = String(obj.id ?? obj.who ?? obj.character ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (!who || !characters.has(who)) who = firstChar;
    if (used.has(who)) return;
    used.add(who);
    const ch = characters.get(who);

    const atRaw = norm(obj.at ?? obj.pos ?? obj.side ?? (ci === 0 ? "center" : ci === 1 ? "right" : "left"));
    const atKey = Object.keys(anchors).find((k) => norm(k) === atRaw) ?? (atRaw.includes("left") ? "left" : atRaw.includes("right") ? "right" : atRaw.includes("center") ? "center" : "center");
    const pos = [...anchors[atKey]];
    pos[1] = STAGE_Y[set] ?? 0;

    const actKey = matchVocab(ACTS, obj.act ?? obj.action ?? obj.mode ?? (idx === 0 ? "stand" : "stand"), "stand");
    const exprRaw = obj.expr ?? obj.face ?? obj.expression;
    const expr = exprRaw && EXPRS.includes(norm(exprRaw)) ? norm(exprRaw) : ch.expr;
    if (exprRaw && !EXPRS.includes(norm(exprRaw))) W(`shot ${id}: unknown expression "${exprRaw}" -> ${expr}`);

    const facing = norm(obj.face ?? obj.facing ?? "");

    // For "walk"/"run" the actor enters from the left edge and crosses to the anchor.
    let face = 0;
    if (atKey === "left") face = 0.42;
    if (atKey === "right") face = -0.42;
    if (atKey === "far-left") face = 0.5;
    if (atKey === "far-right") face = -0.5;
    if (facing === "away" || facing === "back") face = Math.PI;
    if (facing === "left") face = Math.PI / 2;
    if (facing === "right") face = -Math.PI / 2;

    // stagger secondary characters so they never overlap
    if (ci > 0) {
      pos[2] += (ci % 2 === 0 ? 0.45 : -0.35) * (ci > 2 ? 1.6 : 1);
      pos[0] += (ci % 2 === 0 ? -0.25 : 0.25) * (ci > 2 ? 2 : 1);
    }

    cast.push({
      id: who,
      pos,
      face,
      act: actKey,
      expr,
      scale: ch.scale * (atKey.startsWith("far") ? 1.0 : 1.0),
      near: atKey === "front",
    });
  });

  // effects
  const fxRaw = Array.isArray(raw.fx) ? raw.fx : raw.fx ? [raw.fx] : [];
  const fx = [];
  for (const f of fxRaw) {
    const k = String(f).toLowerCase();
    if (["dust", "shafts", "steam", "sparkle", "burst", "puff", "none"].includes(k)) fx.push(k);
  }
  if (fx.length === 0) {
    if (["rails", "desert", "station", "street"].includes(set) && (light === "day" || light === "golden")) fx.push("dust");
    if (set === "office" || set === "boardroom") fx.push("shafts");
    if (set === "station" || set === "tunnel") fx.push("steam");
    if (cast.some((c) => c.act === "raise" || c.act === "cheer")) fx.push("burst");
  }

  // story heat: rough intensity curve (hook strong, settle, build, payoff)
  const heat = clamp(
    Number(raw.heat) || (idx === 0 ? 0.9 : 0.42 + 0.5 * (idx / Math.max(1, RAW.length - 1))) * (camera === "whip" || camera === "tele" ? 1.15 : 1),
    0.15,
    1
  );

  shots.push({
    id,
    a,
    b,
    set,
    variant: (R.next() * 1000) | 0,
    camera,
    lens: clamp(Number(raw.lens) || 0, 0, 2), // 0 = preset default
    roll: clamp(Number(raw.roll) || 0, -0.2, 0.2),
    focus: [0, 1.15, 0],
    cast,
    fx,
    light: { light, endLight: null },
    caption: String(raw.caption ?? "").trim() || text,
    heat: Number(heat.toFixed(3)),
  });
});

if (shots.length === 0) {
  console.error("[compile] no shot had narration text — nothing to render.");
  process.exit(2);
}

// Re-base frames so the film always starts at 0.
const base = shots[0].a;
for (const s of shots) {
  s.a -= base;
  s.b -= base;
}

// Resolve the focus point to the primary cast member so DOF always lands on the face.
for (const s of shots) {
  const main = s.cast.find((c) => c.pos[2] >= -0.5) ?? s.cast[0];
  if (main) s.focus = [main.pos[0], 0, main.pos[2]];
}

/* ------------------------------------------------------------------- light arcs */

// Long stories need the environment to breathe: golden-hour shots drift to dusk,
// interior shots ending on a big beat flick the practicals brighter.
for (let i = 0; i < shots.length; i++) {
  const s = shots[i];
  const next = shots[i + 1];
  if (next && next.set === s.set && s.light.light === "golden" && s.b - s.a > 3.2 * fps) {
    s.light.endLight = "golden";
  }
}

/* ------------------------------------------------------------------------ zones */

const zones = [];
const zoneIndex = new Map();
for (const s of shots) {
  const key = `${s.set}|${s.light.light}`;
  if (!zoneIndex.has(key)) {
    zoneIndex.set(key, zones.length);
    zones.push({ name: s.set, variant: s.variant, light: s.light.light });
  }
}
// Shot keeps a stable pointer to its zone (used for visibility + world offsets).
for (const s of shots) s.zone = zoneIndex.get(`${s.set}|${s.light.light}`);
for (const s of shots) {
  if (!s.light.endLight) continue;
  const key = `${s.set}|${s.light.endLight}`;
  if (!zoneIndex.has(key)) {
    zoneIndex.set(key, zones.length);
    zones.push({ name: s.set, variant: s.variant, light: s.light.endLight });
  }
}

/* --------------------------------------------------------------------- captions */

const captions = [];
if (wordsDoc?.words?.length) {
  let cur = null;
  for (const w of wordsDoc.words) {
    if (!cur || cur.line !== w.line) {
      cur = { line: w.line, words: [] };
      captions.push(cur);
    }
    cur.words.push({ w: w.w, s: w.s, e: w.e });
  }
  for (const c of captions) {
    c.a = round(c.words[0].s * fps);
    c.b = round(c.words[c.words.length - 1].e * fps + 3);
    c.text = c.words.map((x) => x.w).join(" ");
  }
} else {
  for (const s of shots) {
    captions.push({ a: s.a, b: s.b, text: s.caption, words: [] });
  }
}

/* ------------------------------------------------------------------ story build */

/* explicit length: "targetSec" in the plan holds the last shot open so the piece runs
   at least that long. A one-line script is otherwise ~3 s and there is no way to watch
   the walk or the camera move. */
const targetSec = Number(plan.targetSec ?? 0);
if (targetSec > 0 && shots.length) {
  const want = Math.round(targetSec * fps);
  const last = shots[shots.length - 1];
  if (want > last.b) {
    W(`targetSec ${targetSec}: last shot ${(last.b / fps).toFixed(2)}s -> ${(want / fps).toFixed(2)}s (held open)`);
    last.b = want;
  } else if (want < last.b) {
    W(`targetSec ${targetSec} is shorter than the narration (${(last.b / fps).toFixed(1)}s) -> keeping ${(last.b / fps).toFixed(1)}s`);
  }
}

/* a floor, for when the voice did not speak the whole script: TTS that fails partway
   leaves a few seconds of words, and the film then comes out that short with no hint
   why. Hold the last shot open to MIN_SEC and say so instead of shipping 3 s. */
const MIN_SEC = Number(process.env.MIN_SEC ?? 20);
if (shots.length && !(targetSec > 0)) {
  const narrSec = shots[shots.length - 1].b / fps;
  if (narrSec < MIN_SEC) {
    W(`narration is only ${narrSec.toFixed(2)}s, under the ${MIN_SEC}s floor`);
    W(`holding the last shot open to ${MIN_SEC}s — check that the voice spoke every line`);
    shots[shots.length - 1].b = Math.round(MIN_SEC * fps);
  }
}

const totalFrames = shots[shots.length - 1].b;
const musicMood = String(plan.music?.mood ?? plan.mood ?? "curious").toLowerCase();
const bpm = clamp(Number(plan.music?.bpm) || (musicMood.includes("tense") ? 128 : 112), 70, 160);

const story = {
  version: 3,
  title: String(plan.title ?? "Untitled short"),
  fps,
  width,
  height,
  totalFrames,
  durationSec: Number((totalFrames / fps).toFixed(3)),
  shots,
  captions,
  zones,
  music: { mood: musicMood, bpm, key: plan.music?.key ?? "C" },
  voice: {
    engine: String(plan.voice?.engine ?? "chatterbox"),
    seed: Number(plan.voice?.seed ?? 42),
  },
};

/* ----------------------------------------------------------------------- output */

const shotTable = story.shots
  .map(
    (s) =>
      `  ${String(s.id).padStart(2)} ${(s.a / fps).toFixed(1).padStart(5)}s-${(s.b / fps)
        .toFixed(1)
        .padStart(5)}s  ${s.set.padEnd(9)} ${s.light.light.padEnd(8)} ${s.camera.padEnd(9)} ` +
      `${String(s.cast.length)} cast  ${s.caption.slice(0, 34)}`
  )
  .join("\n");

console.log(`[compile] ${story.title} — ${story.shots.length} shots, ${story.durationSec}s @ ${fps}fps ${width}x${height}`);
console.log(shotTable);
if (warn.length) {
  console.log(`[compile] ${warn.length} auto-fix(es):`);
  for (const w of warn) console.log(`  - ${w}`);
}
if (ESTIMATE) console.log("[compile] timing ESTIMATED (no words.json yet) — run TTS then recompile.");

if (!DRY) {
  fs.writeFileSync(OUT, JSON.stringify(story, null, 2) + "\n");
  console.log(`[compile] wrote ${path.relative(ROOT, OUT)}`);
}
