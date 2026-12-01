import storyData from "../../public/story.json";
import type { Story, Shot, V3 } from "./types";

/**
 * story.ts — the camera department.
 *
 * Every shot is described by a *semantic* camera move ("low-push", "tele", "crane"…)
 * picked by the script compiler. This file turns that word into real camera keys,
 * because the look of the reference films is 80% camera grammar:
 *
 *  - low, close eye-lines that put the audience on the ballast, not above it;
 *  - a wide-ish lens (36–44°) that exaggerates depth and convergence of the rails;
 *  - constant, slow creep — the camera is never allowed to sit still;
 *  - a 2–3 frame "settle" kick right after a cut (the frame breathes);
 *  - sub-degree handheld noise, so the image feels shot, not generated;
 *  - shallow depth of field locked on the character's face.
 */

export const STORY = storyData as unknown as Story;
export const FPS = STORY.fps;
export const W = STORY.width;
export const H = STORY.height;
export const TOTAL = STORY.totalFrames;
export const SHOTS: Shot[] = STORY.shots;
export const SHOW_CAPTIONS = true;
export const ENABLE_AUDIO = true;

export type V3T = V3;
export type CamSpec = { pos: V3; look: V3; fov: number; roll: number; cInf: number };

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (t: number) => {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
};
export const smoother = (t: number) => {
  const u = clamp01(t);
  return u * u * u * (u * (u * 6 - 15) + 10);
};
const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 3;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** smooth pseudo-noise: sums of irrational sines, stable for a given seed */
const wob = (t: number, seed = 0) =>
  Math.sin(t * 1.31 + seed * 2.17) * 0.55 +
  Math.sin(t * 2.73 + seed * 5.31) * 0.3 +
  Math.sin(t * 5.11 + seed * 1.73) * 0.15;

export const shotAt = (f: number): Shot => {
  for (const s of SHOTS) if (f >= s.a && f < s.b) return s;
  return SHOTS[SHOTS.length - 1];
};

export const shotById = (id: number): Shot => SHOTS.find((s) => s.id === id) ?? SHOTS[0];

/** per-shot camera; `f` is a global frame, `zoneShift` is added by the world builder */
export const camAt = (f: number): CamSpec => {
  const s = shotAt(f);
  const len = Math.max(1, s.b - s.a);
  const u = clamp01((f - s.a) / len);
  const sec = (f - s.a) / FPS;
  const p = s.focus;
  const heat = s.heat;

  // Offsets are measured from the GROUND under the subject, never from its chest:
  // a 0.95 offset must mean "eye height 95 cm", not "95 cm above the sternum".
  const target = (dx = 0, dy = 0, dz = 0): V3 => [p[0] + dx, dy, p[2] + dz];

  let pos: V3;
  let look: V3;
  let fov: number;
  let roll = s.roll;
  let cInf = 5;

  const creep = smoother(u); // monotonically increasing push, no easing wobble at the ends

  switch (s.camera) {
    case "establish": {
      pos = add(target(1.35, 3.05, 9.2), [-0.9 * creep, -0.35 * creep, -1.1 * creep]);
      look = add(target(0, 1.25, -1.6), [0, 0.25 * creep, 0]);
      fov = 33;
      cInf = 0.8;
      break;
    }
    case "profile": {
      // 3/4 truck: slides across the subject's chest, keeping them on the 1/3 line
      pos = add(target(3.5, 1.2, 2.1), [-1.4 * creep, 0.02 * creep, -0.3 * creep]);
      look = target(0, 1.12, 0);
      fov = 36;
      cInf = 0.9;
      break;
    }
    case "tele": {
      // compression: long lens flattens the world, background stacks up like a diorama
      pos = add(target(0.1, 1.72, 11.5), [0, -0.06 * creep, -3.4 * easeOut(u)]);
      look = target(0, 1.18, -1.2);
      fov = 17.5;
      cInf = 10;
      break;
    }
    case "crane": {
      // rises from ballast height to a god's view: the "holy" railroad reveal
      const r = smoother(u);
      pos = add(target(0.55, 0.72, 5.5), [0.5 * r, 4.9 * r, 1.1 * r]);
      look = add(target(0, 1.2, -2.0), [0, 1.1 * r, -3.4 * r]);
      fov = lerp(41, 46, r);
      cInf = 3.2;
      break;
    }
    case "orbit": {
      const ang = (-0.34 + 1.25 * smoother(u)) * (s.variant % 2 ? 1 : -1);
      const radius = 3.05;
      pos = [
        p[0] + Math.sin(ang) * radius,
        p[1] + 1.22 + 0.08 * Math.sin(u * Math.PI),
        p[2] + Math.cos(ang) * radius,
      ];
      look = target(0, 1.18, 0);
      fov = 36;
      cInf = 4;
      break;
    }
    case "topdown": {
      const ang = 0.22 * smoother(u);
      pos = [p[0] + Math.sin(ang) * 2.4, p[1] + 15.5, p[2] + 2.6 + Math.cos(ang) * 2.4];
      look = target(0, 0, -0.6);
      fov = 44;
      cInf = 2;
      roll = 0;
      break;
    }
    case "dutch": {
      // The desert is a flat wall of sand, so a metre of push barely registers:
      // measured 1.12 mean frame delta against the reference's 5.25. The push is
      // doubled, the camera slides sideways and the roll sweeps through the shot.
      pos = add(target(0.36, 0.85, 4.6), [0.55 * creep, 0.05 * creep, -2.2 * creep]);
      look = target(0, 1.02, 0);
      fov = 39;
      roll = -0.075 - 0.035 * creep + 0.004 * wob(sec * 0.5, s.variant);
      cInf = 5;
      break;
    }
    case "closeup": {
      // A closeup that only drifts 14 cm reads as a still photograph. Measured on
      // the rendered film: 1.17 mean frame delta against the reference's 5.25.
      // The push is now half a metre with a slow lateral slide.
      pos = add(target(0.3, 1.55, 2.55), [0.22 * creep + 0.02 * Math.sin(sec * 0.6), -0.03 * creep, -0.95 * creep]);
      look = target(0, 1.42, 0);
      fov = 29;
      cInf = 0.5;
      break;
    }
    case "whip": {
      const k = easeOut(u * 2.4);
      pos = add(target(-3.5, 1.28, 2.35), [4.5 * k, -0.12 * k, 0.45 * k]);
      look = add(target(-1.2, 1.15, 0), [1.2 * k, 0, 0]);
      fov = lerp(46, 34, k);
      roll = 0.05 * Math.sin(k * Math.PI) + s.roll;
      cInf = 5;
      break;
    }
    case "static": {
      pos = add(target(0.34, 1.15, 5.1), [0, 0.04 * creep, -0.3 * creep]);
      look = target(0, 1.16, 0);
      fov = 35;
      cInf = 5;
      break;
    }
    case "low-push":
    default: {
      // THE house shot: camera at knee height on the track centre-line, wide lens,
      // pushing in so the rails converge into the character's silhouette.
      pos = add(target(0.26, 0.95, 4.85), [1.05 * creep, 0.10 * creep, -3.3 * creep]);
      look = target(0, 1.08 + 0.05 * creep, 0);
      fov = 44 - 6 * creep;
      roll = s.roll + 0.07 * (creep - 0.5);
      cInf = 0.4;
      break;
    }
  }

  // ---- craft layer: handheld drift, settle kick, focus pull -------------------
  const hh = 1 + heat * 0.6;
  const dx = wob(sec * 0.9, s.variant) * 0.012 * hh;
  const dy = wob(sec * 0.77 + 11, s.variant + 3) * 0.009 * hh;
  const dz = wob(sec * 0.61 + 5, s.variant + 7) * 0.008 * hh;
  pos = [pos[0] + dx, pos[1] + dy, pos[2] + dz];
  look = [
    look[0] + wob(sec * 0.83 + 2, s.variant + 5) * 0.014,
    look[1] + wob(sec * 0.71 + 7, s.variant + 1) * 0.011,
    look[2],
  ];

  // settle: 4 frames of tiny dolly-back after each cut, like the operator easing off
  const k = f - s.a;
  if (k < 4) {
    const e = 1 - k / 4;
    const back = 0.045 * e * e;
    const fwd: V3 = [look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]];
    const L = Math.hypot(...fwd) || 1;
    pos = [pos[0] - (fwd[0] / L) * back, pos[1] - (fwd[1] / L) * back, pos[2] - (fwd[2] / L) * back];
    roll += 0.006 * e;
  }

  // lens override from the script (0 = preset, +1 = 20% tighter)
  fov = fov / (1 + 0.2 * s.lens);

  return { pos, look, fov, roll, cInf: cInf * (s.lens ? 1 : 1) };
};

export const focusAt = (f: number): V3 => {
  const p = shotAt(f).focus;
  return [p[0], 1.45, p[2]];
};

/** circle-of-confusion for the depth-of-field pass: higher = shallower depth */
export const dofAt = (f: number): { cInf: number } => ({ cInf: camAt(f).cInf });

export const flashLevelAt = (): number => 0;

export const layersAt = (f: number): { id: number; alpha: number }[] => [{ id: shotAt(f).id, alpha: 1 }];

/** continuous light mood, with an optional second half-shot mood for long beats */
export const lightAt = (f: number): Shot["light"]["light"] => {
  const s = shotAt(f);
  if (s.light.endLight && s.b - s.a > FPS * 3 && f > s.a + (s.b - s.a) * 0.55) {
    return s.light.endLight;
  }
  return s.light.light;
};
