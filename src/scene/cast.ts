import * as THREE from "three";
import { Actor, Fx, Pool, SU, charCanvasSize, drawContactBlob, drawSunShadowTail } from "../engine/billboard";
import { LIGHTS } from "../engine/lights";
import {
  Expr,
  Outfit,
  SKIN,
  WARM_SKIN,
  WordTiming,
  blinkAt,
  bodyFront,
  fxBurst,
  isSpeakingAt,
} from "../engine/toon";
import wordsData from "../../public/audio/words.json";
import { FPS, smooth, smooth as ease } from "./story";
import type { ActName, Shot } from "./types";

const WORDS = ((wordsData as { words?: WordTiming[] }).words ?? []) as WordTiming[];

/* --------------------------------------------------------------- cast library */
/* Every outfit is tuned against the reference films: one saturated hero colour
   per character, dark separable silhouette, one accessory that reads at 60 m.   */

const INK = "#241726";

export const OUTFITS: Record<string, Outfit> = {
  railman: {
    jacket: "#1f7a72", pants: "#243044", boots: INK, hat: "flatcap", cap: "#2f5f86", stripes: "#eef4f8",
    overalls: "#1f7a72", collar: "#eef4f8", skin: SKIN, moustache: undefined, hair: "#4a2f20",
  },
  worker: {
    jacket: "#a95f2b", pants: "#3a3f4a", boots: INK, hat: "flatcap", cap: "#6b4a2f", overalls: "#8a4d24",
    collar: "#e8dcc8", skin: SKIN,
  },
  boss: {
    jacket: "#7a5a2e", pants: "#3c3226", boots: INK, hat: "bowler", cap: "#2b2833", vest: "#c8a44a",
    pocketWatch: true, moustache: "#2b2833", tie: "#3f2d1c", collar: "#f4efe4", skin: SKIN, build: "stout",
  },
  financier: {
    jacket: "#2e3142", pants: "#242633", boots: INK, hat: "tophat", vest: "#8e3b3b", tie: "#c9b06a",
    pocketWatch: true, collar: "#f4efe4", skin: SKIN,
  },
  officer: {
    jacket: "#22345c", pants: "#1b2740", boots: INK, hat: "guard_cap", cap: "#22345c", sash: "#d8b24c",
    buttons: "#e8c45a", collar: "#12203a", skin: SKIN, moustache: "#2b2833",
  },
  engineer: {
    jacket: "#4a5568", pants: "#2b3240", boots: INK, hat: "cap", cap: "#3c4a5c", overalls: "#5d6b80",
    skin: SKIN, glasses: "round", stubble: "#5b5b5b",
  },
  newsboy: {
    jacket: "#8e3b3b", pants: "#4c4038", boots: INK, hat: "flatcap", cap: "#4c4038", skin: SKIN, build: "kid",
  },
  kid: { jacket: "#3f7fa8", pants: "#5a4a3a", boots: INK, hat: "hair", hair: "#4a2e1d", skin: SKIN, build: "kid" },
  lady: {
    jacket: "#6b3f78", pants: "#4a3350", boots: INK, hat: "bun_pencil", hair: "#3a2418", dress: "#7a4b86",
    sash: "#c99bd6", skin: SKIN, collar: "#f4efe4",
  },
  townsfolk: {
    jacket: "#6f6a52", pants: "#4a3f33", boots: INK, hat: "hair", hair: "#5b4630", vest: "#8d7f5f", skin: SKIN,
  },
  mayor: {
    jacket: "#3a3a48", pants: "#2b2b36", boots: INK, hat: "tophat", vest: "#b8452f", sash: "#d8b24c",
    pocketWatch: true, moustache: "#2b2833", skin: SKIN, build: "stout",
  },
  hermit: {
    jacket: "#5e4b36", pants: "#4a3d2e", boots: INK, hat: "hair", hair: "#cfc4b0", torsoMode: "robe",
    skin: WARM_SKIN, glasses: "round",
  },
  soldier: { jacket: "#4d5b3a", pants: "#3a4430", boots: INK, hat: "shako", cap: "#4d5b3a", skin: SKIN },
  crowd: {
    jacket: "#6a6350", pants: "#453b30", boots: INK, hat: "flatcap", cap: "#5a5040", skin: SKIN,
  },
};

export const outfitFor = (name: string): Outfit => OUTFITS[name] ?? OUTFITS.railman;

const actMode = (a: ActName): "march" | "stroll" | "run" | "stand" => {
  switch (a) {
    case "walk":
      return "march";
    case "run":
      return "run";
    case "cheer":
    case "raise":
      return "stand";
    default:
      return "stand";
  }
};

type Arms = { armL?: "hang" | "hip" | "point" | "raise" | "think" | "shrug" | "wave"; armR?: "hang" | "hip" | "point" | "raise" | "think" | "shrug" | "wave"; armK?: number; prop?: "newspaper" | "clipboard" | "contract" | "cash" | "briefcase" | "stopwatch" | null };

/** which arm gesture + prop an action maps to, with its own timing curve */
const actArms = (a: ActName, u: number, t: number): Arms => {
  const beat = smooth(u * 2.2);
  switch (a) {
    case "point":
      return { armR: "point", armK: beat, armL: "hang" };
    case "hip":
      return { armR: "hip", armL: "hip", armK: 1 };
    case "wave":
      return { armR: "wave", armK: beat };
    case "shrug":
      // Held at armK 1 the shrug is a still frame; the arms now rise through the
      // shot so the pose has a beat of its own.
      return { armL: "shrug", armR: "shrug", armK: 0.15 + 0.85 * beat };
    case "think":
      return { armR: "think", armK: 1, armL: "hip" };
    case "read":
      return { armL: "hang", armR: "hang", prop: "newspaper" };
    case "raise":
    case "cheer":
      return { armL: "raise", armR: "raise", armK: beat };
    case "slump":
      return { armL: "hang", armR: "hang", armK: 0.82 + 0.18 * Math.sin(u * Math.PI) };
    case "walk":
      return { armK: 0 };
    case "run":
      return { armK: 0 };
    case "stand":
    default:
      return { armL: "hang", armR: "hang" };
  }
};

const exprFor = (a: ActName, base: string): Expr => {
  const ok = (e: string): e is Expr => typeof e === "string" && e.length > 0;
  const pick: Record<string, string> = {
    point: "stern",
    hip: "smug",
    wave: "grin",
    shrug: "nervous",
    think: "neutral",
    read: "stern",
    raise: "laugh",
    cheer: "laugh",
    slump: "tired",
    run: "shock",
    walk: "neutral",
  };
  return (ok(base) && base !== "neutral" ? base : pick[a] ?? "neutral") as Expr;
};

/* ------------------------------------------------------------------- staging */

export type CastCtx = {
  frame: number;
  shot: Shot;
  light: "day" | "golden" | "interior" | "night";
  cam: THREE.PerspectiveCamera;
  pool: Pool;
  actors: Actor[];
  fxs: Fx[];
  base: THREE.Vector3; // zone origin in world space
};

const GROUND_Y: Record<string, number> = {
  rails: 0.18, canyon: 0.18, tunnel: 0.18, station: 0.18,
  street: 0.03, desert: 0.03, office: 0.14, boardroom: 0.14, aerial: 0.03,
};

export function stageCast(ctx: CastCtx) {
  const { frame, shot, light, cam, pool, actors, fxs, base } = ctx;
  actors.forEach((a) => {
    a.mesh.visible = false;
    a.r = null;
  });
  fxs.forEach((x) => {
    x.mesh.visible = false;
    x.r = null;
  });

  const L = LIGHTS[light];
  const blobHex = `#${L.blob.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`;
  // top of the walking surface per set: sleepers and floor boards sit above y=0,
  // so a blob drawn at 0.03 would be buried inside them and never show
  const gy = GROUND_Y[shot.set] ?? 0.03;
  const t = frame / FPS;
  const u = Math.min(1, Math.max(0, (frame - shot.a) / Math.max(1, shot.b - shot.a)));

  let aIdx = 0;
  let fIdx = 0;

  for (const member of shot.cast) {
    if (aIdx >= actors.length) break;
    const actor = actors[aIdx++];
    const outfit = outfitFor(member.id);

    // --- movement path -------------------------------------------------------
    // marching actors enter from the camera side and settle on their mark, which
    // is what sells "walking through the world" without animating a skeleton.
    const moving = member.act === "walk" || member.act === "run";
    const speed = member.act === "run" ? 2.1 : 1.0;
    const enter = moving ? -(1 - ease(u * speed)) * (member.act === "run" ? 3.6 : 2.4) : 0;
    const x = member.pos[0] + base.x + (moving ? 0 : 0) + (member.near ? 0 : 0);
    const z = member.pos[2] + base.z + enter;
    const y = member.pos[1] + base.y;
    // No world-space bob: bodyFront/bodyBack already bob at 2.2-2.4% of the
    // figure's height, locked to the leg phase. A second, faster bob here beat
    // against it and read as a tremble instead of a step.

    const dist = cam.position.distanceTo(new THREE.Vector3(x, y + 1.0, z));
    const [cw, ch, k] = charCanvasSize(dist);
    const speaking = isSpeakingAt(WORDS, t);
    const blink = blinkAt(frame, 68, 13, -999);

    const arms = actArms(member.act, u, t);
    const expr = exprFor(member.act, member.expr);
    const hop = member.act === "cheer" || member.act === "raise" ? Math.max(0, Math.sin(u * Math.PI * 3)) * 0.05 : 0;
    // One stride per 20 frames = 10 frames per step (reference: 9-12) and 2.7
    // steps a second. The old /11 doubled that and the body bounce hit 5.4 Hz,
    // which is what looked like shivering.
    const phase = frame / (member.act === "run" ? 12 : 20);
    const mouth: "auto" | undefined = speaking ? "auto" : undefined;

    // Animated on ones: a walking pose is redrawn every frame. Quantising it to
    // 24 poses per shot held each drawing for ~5 frames while the body bobbed
    // every frame, which strobed.
    const pose = moving ? phase.toFixed(3) : String((u * 24) | 0);
    const key = `${member.id}|${member.act}|${expr}|${blink}|${mouth ? "talk" : "idle"}|${arms.armK?.toFixed(2) ?? ""}|${pose}|${member.face.toFixed(2)}`;
    actor.r = pool.req(`cast_${key}`, cw, ch, k, (p) =>
      bodyFront(p, outfit, {
        mode: actMode(member.act),
        phase: moving ? phase : undefined,
        expr,
        blink,
        mouthOpen: mouth,
        facing: 0,
        armL: arms.armL,
        armR: arms.armR,
        armK: arms.armK ?? 1,
        wave: member.act === "wave" ? 0.5 + 0.5 * Math.sin(t * 7) : undefined,
        prop: (arms.prop as never) ?? null,
        hop,
        tilt: member.face * 0.12,
        seed: 3,
      })
    );

    actor.mesh.position.set(x, y, z);
    actor.mesh.scale.setScalar(member.scale);
    actor.mesh.rotation.set(0, 0, 0);
    actor.mesh.lookAt(cam.position.x, y + 1.0, cam.position.z);
    actor.mesh.rotateZ(member.face * 0.5);
    actor.mesh.visible = true;

    // contact shadow
    if (fIdx < fxs.length) {
      const blob = fxs[fIdx++];
      blob.r = drawContactBlob(pool, blobHex);
      blob.mesh.position.set(x, y + gy, z + 0.04);
      blob.mesh.rotation.set(-Math.PI / 2, 0, 0);
      blob.mesh.scale.set(0.86 * member.scale, 0.6 * member.scale, 1);
      blob.mesh.visible = true;
    }
    // sun shadow tail keeps them planted on the ground plane
    if (fIdx < fxs.length) {
      const tail = fxs[fIdx++];
      tail.r = drawSunShadowTail(pool, blobHex);
      const dir = light === "golden" ? -0.85 : -0.52;
      tail.mesh.position.set(x + dir * 0.5, y + gy - 0.005, z - 0.44 * member.scale);
      tail.mesh.rotation.set(-Math.PI / 2, 0, light === "golden" ? -1.15 : -0.78);
      tail.mesh.scale.set(1.45 * member.scale, 3.0 * member.scale, 1);
      tail.mesh.visible = true;
    }
    // payoff burst
    if ((member.act === "raise" || member.act === "cheer") && fIdx < fxs.length && u > 0.25) {
      const fx = fxs[fIdx++];
      fx.use(false);
      const age = Math.min(1, (u - 0.25) / 0.6);
      fx.r = pool.req(`burst_${Math.round(age * 10)}_${shot.variant % 3}`, 384, 384, 384 / 500, (p) =>
        fxBurst(p, age, "#fff3b0", 10, 40, 220)
      );
      fx.mesh.position.set(x, y + 1.85, z + 0.2);
      fx.mesh.scale.setScalar(1.1);
      fx.mesh.lookAt(cam.position);
      fx.mesh.visible = true;
    }
  }

  pool.flush();
  actors.forEach((a) => {
    if (a.mesh.visible) a.bind();
  });
  fxs.forEach((x) => {
    if (x.mesh.visible) x.bind();
  });
  void SU;
}
