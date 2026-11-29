/**
 * Story IR — the ONLY contract between the script compiler (scripts/compile-plan.mjs)
 * and the renderer. Everything here is fully resolved: no optional fields are
 * allowed to reach the renderer, so a malformed LLM plan can never crash a render.
 */

export type V3 = [number, number, number];

export type LightMode = "day" | "golden" | "interior" | "night";

export type SetName =
  | "rails"
  | "canyon"
  | "tunnel"
  | "station"
  | "office"
  | "street"
  | "boardroom"
  | "aerial"
  | "desert";

export type CameraMove =
  | "low-push"
  | "establish"
  | "profile"
  | "tele"
  | "crane"
  | "orbit"
  | "topdown"
  | "dutch"
  | "closeup"
  | "whip"
  | "static";

export type ActName =
  | "stand"
  | "walk"
  | "run"
  | "point"
  | "hip"
  | "wave"
  | "shrug"
  | "think"
  | "read"
  | "raise"
  | "cheer"
  | "slump";

export type FxName = "dust" | "shafts" | "steam" | "sparkle" | "burst" | "puff" | "none";

export type CastSlot = {
  /** character id from plan.characters */
  id: string;
  /** resolved world position inside the set (zone-local metres) */
  pos: V3;
  /** yaw facing in radians (0 = toward camera at shot start) */
  face: number;
  act: ActName;
  /** resolved expression, either the shot expression or the character's default */
  expr: string;
  /** uniform scale multiplier */
  scale: number;
  /** draw order hint: true = stand in front of any foreground blur element */
  near: boolean;
};

export type ShotLighting = {
  light: LightMode;
  /** optional secondary mood applied to the last third of the shot (keeps long shots alive) */
  endLight: LightMode | null;
};

export type Shot = {
  id: number;
  a: number;
  b: number;
  set: SetName;
  /** index into Story.zones — the only set that is visible during this shot */
  zone: number;
  /** set variant seed: drives per-shot prop jitter so repeated sets never look cloned */
  variant: number;
  camera: CameraMove;
  lens: number;
  roll: number;
  /** ground point under the subject (x,z of the subject); y is always 0 */
  focus: V3;
  cast: CastSlot[];
  fx: FxName[];
  light: ShotLighting;
  /** caption text for this shot (already split into chunks by the compiler) */
  caption: string;
  /** 0..1 story intensity, drives music dynamics + camera energy */
  heat: number;
};

export type Caption = {
  a: number;
  b: number;
  text: string;
  words: { w: string; s: number; e: number }[];
};

export type Story = {
  version: 3;
  title: string;
  fps: number;
  width: number;
  height: number;
  totalFrames: number;
  durationSec: number;
  shots: Shot[];
  captions: Caption[];
  /** unique sets in build order; index matches the zone offset */
  zones: { name: SetName; variant: number; light: LightMode }[];
  music: { mood: string; bpm: number; key: string };
  voice: { engine: string; seed: number };
};
