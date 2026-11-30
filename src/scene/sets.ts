import * as THREE from "three";
import { Batch, V, addCartoonVeg, boxGeo, lam, quad } from "../engine/buildHelper";
import { NOINK } from "../engine/ink";
import { bed, ctex, planks, rep, rng, stone, water as waterTex } from "../engine/paint";
import { hazardStripeHD, makeSignTex, slateRockHD } from "../engine/paintWorld";
import type { LightMode, SetName } from "./types";

/**
 * sets.ts — the location department.
 *
 * Nine parametric sets, each built once at start-up in its own "zone" (a group
 * parked far away from every other zone). A shot only turns its own zone on, so
 * one scene can travel from a canyon to a boardroom with a hard cut and no load.
 *
 * Everything is deterministic: same variant seed -> identical rocks, props, dust.
 */

const INK = "#1f1526";

/* ------------------------------------------------------------------ materials */

const railTex = () =>
  ctex("railSpec", 64, 512, (g) => {
    // painted anisotropic highlight: rails run away from camera, so a hard bright
    // band down the crown plus a cool shadow on the web reads as polished steel.
    const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, "#4a4f58");
    gr.addColorStop(0.16, "#8f97a3");
    gr.addColorStop(0.42, "#ffffff");
    gr.addColorStop(0.58, "#cfd6e0");
    gr.addColorStop(0.8, "#5b616b");
    gr.addColorStop(1, "#33373d");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 512);
    g.fillStyle = "rgba(255,255,255,.35)";
    g.fillRect(20, 0, 6, 512);
  });

const MATS = {
  rail: () => lam("railMat", () => ({ map: rep(railTex(), 1, 8), color: "#e4e8ee" })),
  sleeper: () => lam("sleeper", () => ({ map: rep(planks(), 1, 1), color: "#6b452a" })),
  ballast: () => lam("ballast", () => ({ map: rep(bed(), 1, 1), color: "#f6e0bb" })),
  cliffWarm: () => lam("cliffWarm", () => ({ map: rep(slateRockHD("#c2794f", "#8a4526"), 5, 1.6), color: "#d99a6e" })),
  cliffWarm2: () => lam("cliffWarm2", () => ({ map: rep(slateRockHD("#a95c38", "#6d3418"), 6, 2), color: "#bd7f59" })),
  cliffWarm3: () => lam("cliffWarm3", () => ({ map: rep(slateRockHD("#d89a६6".replace("६","6"), "#9c5a30"), 2, 2), color: "#f2c39a" })),
  cliffRed: () => lam("cliffRed", () => ({ map: rep(slateRockHD("#b8542f", "#7c2a14"), 5, 1.6), color: "#d1704a" })),
  cliffRed2: () => lam("cliffRed2", () => ({ map: rep(slateRockHD("#9c4426", "#5e1f0e"), 6, 2), color: "#b25c3c" })),
  cliffRed3: () => lam("cliffRed3", () => ({ map: rep(slateRockHD("#cf6a40", "#8a3a1c"), 1.5, 2), color: "#ef9a70" })),
  cliffCool: () => lam("cliffCool", () => ({ map: rep(slateRockHD("#6a7286", "#3c4252"), 2, 1), color: "#aab4c8" })),
  cliffCool2: () => lam("cliffCool2", () => ({ map: rep(slateRockHD("#565c6e", "#2c3140"), 3, 1), color: "#8f99ad" })),
  rock: () => lam("rockGrey", () => ({ map: rep(slateRockHD("#7c7268", "#4f463f"), 1, 1), color: "#b0a294" })),
  wood: () => lam("woodPlank", () => ({ map: rep(planks(), 1, 1), color: "#d2a071" })),
  woodDark: () => lam("woodDark", () => ({ map: rep(planks(), 1, 1), color: "#8a5a3a" })),
  beam: () => lam("beamMat", () => ({ color: "#7d4f2e" })),
  metal: () => lam("metalDark", () => ({ color: "#3d4450" })),
  metalWarm: () => lam("metalWarm", () => ({ color: "#8a6a3a" })),
  water: () => lam("waterMat", () => ({ map: rep(waterTex(), 8, 8), color: "#8fd0ff" })),
  sand: () => lam("sandMat", () => ({ map: rep(bed(), 10, 10), color: "#e8c48f" })),
  grass: () => lam("grassMat2", () => ({ color: "#8fae5e" })),
  wall: () => lam("wallPlaster", () => ({ color: "#d9c2a4" })),
  paperWall: () => lam("paperWall", () => ({ map: rep(stone(), 2, 2), color: "#d8cbb4" })),
  carpet: () => lam("carpetRed", () => ({ color: "#a2263a" })),
  gold: () => lam("goldMat", () => ({ color: "#d9b45a" })),
  cloth: () => lam("clothCream", () => ({ color: "#efe6d2" })),
  black: () => lam("blackMat", () => ({ color: "#22212a" })),
};

/* ------------------------------------------------------------------- helpers */

type Mat = THREE.Material | (() => THREE.Material);
const resolve = (m: Mat): THREE.Material => (typeof m === "function" ? m() : m);

const box = (b: Batch, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: Mat, tile = 0) =>
  b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1), tile), resolve(m));

const ground = (b: Batch, m: Mat, x = 60, z0 = -90, z1 = 20, y = 0, tile = 8) =>
  b.add(quad(V(-x, y, z0), V(-x, y, z1), V(x, y, z1), V(x, y, z0), tile, tile / 2), resolve(m));

/** eroded sandstone wall: stacked slabs of three tones, stepped skyline, boulder
 *  apron — the reference's canyons are never one flat curtain of rock. */
const cliffWall = (b: Batch, x: number, z0: number, z1: number, h: number, seed: number, mats: Mat[], lean = 0) => {
  const r = rng(seed);
  const step = 5.4 + r() * 1.4;
  const dir = x > 0 ? 1 : -1;
  const depth = 3.4 + r() * 1.6;
  let y0 = -2;
  for (let z = z0; z < z1; z += step) {
    const hh = h * (0.8 + r() * 0.3);
    const w = step * 1.06;
    const dx = lean * (0.6 + r() * 0.4) + (r() - 0.5) * 0.7;
    const m = mats[0];
    const xa = x + dx - (dir > 0 ? depth : 0);
    const xb = x + dx + (dir > 0 ? 0 : depth);
    // one solid rock mass per step — never a stack of thin planks
    box(b, xa, y0, z - w * 0.1, xb, hh * 0.74, z + w, resolve(m), 3.4);
    // a single overhanging cap band: horizontal strata, not vertical stripes
    box(b, xa + (dir > 0 ? 0.3 : -0.3), hh * 0.74, z + w * 0.04, xb - (dir > 0 ? 0.7 : -0.7), hh, z + w * 0.96, resolve(mats[1]), 2.6);
    // one off-tone buttress every few steps, set back into the wall so it reads
    // as a fold in the rock instead of a separate plank
    if (r() > 0.6) {
      const bz = z + w * 0.3;
      box(b, x + dir * 0.5 - (dir > 0 ? 1.4 : 0), -2, bz, x + dir * 0.5 + (dir > 0 ? 0 : 1.4), hh * 0.7, bz + 2.2, resolve(mats[2] ?? mats[1]), 3);
    }
    // boulder apron at the base
    if (r() > 0.3) {
      const bx = x - dir * (1.2 + r() * 2.4);
      const br = 0.5 + r() * 1.2;
      b.add(new THREE.DodecahedronGeometry(br, 0).scale(1.35, 0.8, 1.15).translate(bx, br * 0.5 - 0.25, z + r() * w), resolve(m));
    }
    y0 = 0;
  }
};

const mesa = (b: Batch, x: number, z: number, w: number, h: number, seed: number, mats: Mat[]) => {
  const r = rng(seed);
  const M = (k: number) => resolve(mats[k % mats.length]);
  // talus cone, cliff band, cap rock — three masses, each slightly offset
  b.add(new THREE.CylinderGeometry(w * 0.5, w * 0.78, h * 0.34, 9, 1).translate(x, h * 0.17 - 1, z), M(1));
  b.add(new THREE.CylinderGeometry(w * 0.42, w * 0.52, h * 0.62, 9, 1).translate(x + (r() - 0.5) * 2, h * 0.34 + h * 0.31 - 1, z), M(0));
  b.add(new THREE.CylinderGeometry(w * 0.44, w * 0.42, h * 0.08, 9, 1).translate(x + (r() - 0.5) * 2, h * 0.96 - 1, z), M(2));
  for (let i = 0; i < 5; i++) {
    const a = r() * Math.PI * 2;
    const rr = w * (0.34 + r() * 0.2);
    const bh = h * (0.1 + r() * 0.18);
    b.add(new THREE.CylinderGeometry(rr * 0.28, rr * 0.42, bh, 7, 1).translate(x + Math.cos(a) * rr, bh * 0.5 - 1, z + Math.sin(a) * rr), M(2));
  }
};

const cactus = (b: Batch, x: number, y: number, z: number, h: number, seed: number) => {
  const r = rng(seed);
  const m = lam("cactusGreen", () => ({ color: "#4f8a52" }));
  const w = 0.16 + r() * 0.06;
  box(b, x - w, y, z - w, x + w, y + h, z + w, m);
  if (r() > 0.3) box(b, x - w * 2.6, y + h * 0.45, z - w * 0.9, x - w, y + h * 0.45 + w * 2.4, z + w * 0.9, m);
  if (r() > 0.5) box(b, x + w, y + h * 0.6, z - w * 0.9, x + w * 2.4, y + h * 0.6 + w * 2.1, z + w * 0.9, m);
};

const telegraph = (b: Batch, x: number, z: number, h = 6.2) => {
  box(b, x - 0.09, 0, z - 0.09, x + 0.09, h, z + 0.09, MATS.woodDark());
  box(b, x - 0.9, h - 0.7, z - 0.06, x + 0.9, h - 0.55, z + 0.06, MATS.woodDark());
  box(b, x - 0.62, h - 0.95, z - 0.04, x - 0.56, h - 0.55, z + 0.04, MATS.metal);
  box(b, x + 0.56, h - 0.95, z - 0.04, x + 0.62, h - 0.55, z + 0.04, MATS.metal);
};

/** the hero prop: a length of track that converges into frame */
const track = (b: Batch, z0: number, z1: number, opts: { ballastW?: number; gauge?: number; sleeper?: boolean } = {}) => {
  const bw = opts.ballastW ?? 2.6;
  const gauge = opts.gauge ?? 0.72; // half-gauge in metres (1.44 m track)
  // the bed sits just under the sleeper tops and tiles once per ~2 m, so a stone is
  // a few centimetres on the ground instead of texture noise
  b.add(quad(V(-bw, 0.12, z0), V(-bw, 0.12, z1), V(bw, 0.12, z1), V(bw, 0.12, z0), 1.4, (z1 - z0) / 2), MATS.ballast());
  // embankment shoulders
  b.add(quad(V(-bw - 1.4, -0.55, z0), V(-bw, 0.02, z1), V(-bw, 0.02, z0), V(-bw - 1.4, -0.55, z1), 1, (z1 - z0) / 3), MATS.ballast());
  b.add(quad(V(bw, 0.02, z0), V(bw + 1.4, -0.55, z1), V(bw + 1.4, -0.55, z0), V(bw, 0.02, z1), 1, (z1 - z0) / 3), MATS.ballast());
  if (opts.sleeper !== false) {
    const sw = Math.min(1.12, bw - 0.12); // a sleeper is ~2.6 m long, not the whole ballast bed
    for (let z = z1; z > z0; z -= 0.72) {
      const t = 1 - Math.min(1, (z1 - z) / 60);
      box(b, -sw, 0.02, z - 0.12, sw, 0.14 + t * 0.02, z + 0.12, MATS.sleeper());
    }
  }
  for (const s of [-1, 1]) {
    box(b, s * gauge - 0.055, 0.14, z0, s * gauge + 0.055, 0.3, z1, MATS.rail());
  }
};

const trestle = (b: Batch, z0: number, z1: number, deckY: number, bottomY: number) => {
  const span = 5;
  for (let z = z0; z < z1; z += span) {
    const h = deckY - bottomY;
    for (const s of [-1, 1]) {
      // splayed legs
      b.add(quad(V(s * 1.15, deckY, z + 0.3), V(s * 2.5, bottomY, z + 0.3), V(s * 2.5, bottomY, z + 0.55), V(s * 1.15, deckY, z + 0.55), 1, 1), MATS.beam());
      b.add(quad(V(s * 2.5, bottomY, z + 0.3), V(s * 1.15, deckY, z + 0.3), V(s * 1.15, deckY, z + 0.55), V(s * 2.5, bottomY, z + 0.55), 1, 1), MATS.beam());
    }
    for (let k = 1; k <= 3; k++) {
      const y = deckY - (h * k) / 4;
      const w = 1.1 + (2.4 - 1.1) * (k / 4);
      box(b, -w, y, z + 0.28, w, y + 0.18, z + 0.58, MATS.beam());
    }
    // diagonal cross bracing
    b.add(quad(V(-1.4, deckY - h * 0.2, z + 0.3), V(1.4, deckY - h * 0.45, z + 0.3), V(1.4, deckY - h * 0.45, z + 0.42), V(-1.4, deckY - h * 0.2, z + 0.42), 1, 1), MATS.beam());
    b.add(quad(V(1.4, deckY - h * 0.6, z + 0.3), V(-1.4, deckY - h * 0.85, z + 0.3), V(-1.4, deckY - h * 0.85, z + 0.42), V(1.4, deckY - h * 0.6, z + 0.42), 1, 1), MATS.beam());
  }
  // deck
  box(b, -1.9, deckY - 0.16, z0, 1.9, deckY, z1, MATS.wood());
  for (const s of [-1, 1]) box(b, s * 1.85, deckY, z0, s * 1.98, deckY + 0.06, z1, MATS.metal());
  // safety railing
  for (let z = z0; z < z1; z += 2.4) {
    for (const s of [-1, 1]) box(b, s * 1.9 - 0.04, deckY, z - 0.04, s * 1.9 + 0.04, deckY + 1.05, z + 0.04, MATS.metal());
  }
  for (const s of [-1, 1]) {
    box(b, s * 1.9 - 0.05, deckY + 1.0, z0, s * 1.9 + 0.05, deckY + 1.08, z1, MATS.metal());
    box(b, s * 1.9 - 0.04, deckY + 0.55, z0, s * 1.9 + 0.04, deckY + 0.62, z1, MATS.metal());
  }
};

const barrel = (b: Batch, x: number, y: number, z: number, s = 1) => {
  box(b, x - 0.26 * s, y, z - 0.26 * s, x + 0.26 * s, y + 0.72 * s, z + 0.26 * s, MATS.woodDark());
  box(b, x - 0.28 * s, y + 0.2 * s, z - 0.28 * s, x + 0.28 * s, y + 0.26 * s, z + 0.28 * s, MATS.metal());
  box(b, x - 0.28 * s, y + 0.5 * s, z - 0.28 * s, x + 0.28 * s, y + 0.56 * s, z + 0.28 * s, MATS.metal());
};

const crate = (b: Batch, x: number, y: number, z: number, s = 0.8) =>
  box(b, x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, MATS.wood());

/** billboard card (crowd / poster / distant figure) — always unlit + excluded from ink */
const card = (parent: THREE.Object3D, tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, rotY = 0) => {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  m.layers.set(NOINK);
  parent.add(m);
  return m;
};

const crowdTex = (n: number, seed: number, dark = true) =>
  ctex(`crowd_${n}_${seed}_${dark ? 1 : 0}`, 512, 256, (g, r) => {
    const cols = ["#3a4a5e", "#5a4638", "#4a5548", "#5e3a3a", "#3e3e52"];
    for (let i = 0; i < n; i++) {
      const x = 20 + (i / Math.max(1, n - 1)) * 470;
      const s = 0.8 + r() * 0.35;
      const yb = 250;
      const hh = 130 * s;
      g.fillStyle = dark ? "#2a2420" : cols[i % cols.length];
      // body
      g.beginPath();
      g.moveTo(x - 26 * s, yb);
      g.bezierCurveTo(x - 30 * s, yb - hh * 0.5, x - 22 * s, yb - hh * 0.62, x, yb - hh * 0.62);
      g.bezierCurveTo(x + 22 * s, yb - hh * 0.62, x + 30 * s, yb - hh * 0.5, x + 26 * s, yb);
      g.fill();
      // head
      g.fillStyle = dark ? "#332a25" : "#efe6d8";
      g.beginPath();
      g.ellipse(x, yb - hh * 0.82, 22 * s, 25 * s, 0, 0, 7);
      g.fill();
      // hat
      g.fillStyle = dark ? "#241d18" : "#2e2a26";
      g.fillRect(x - 26 * s, yb - hh * 0.94, 52 * s, 6 * s);
      g.fillRect(x - 15 * s, yb - hh * 1.06, 30 * s, 14 * s);
    }
  });

const posterTex = (title: string, sub: string, bg = "#f4ecd8", ink = "#8e2020") =>
  ctex(`poster_${title}_${sub}_${bg}_${ink}`, 512, 320, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 320);
    g.strokeStyle = ink;
    g.lineWidth = 8;
    g.strokeRect(14, 14, 484, 292);
    g.fillStyle = ink;
    g.textAlign = "center";
    g.font = "bold 54px Georgia, serif";
    g.fillText(title, 256, 112);
    g.font = "bold 38px Georgia, serif";
    g.fillText(sub, 256, 190);
    g.font = "20px Georgia, serif";
    g.fillText("— · —", 256, 240);
  });

/* ---------------------------------------------------------------- the sets */

function buildRails(b: Batch, r: () => number, lux: THREE.Group) {
  ground(b, MATS.sand());
  track(b, -110, 12);
  // canyon walls either side give the reference's tunnel-of-rock feel
  cliffWall(b, -17, -95, 18, 27, 11, [MATS.cliffWarm, MATS.cliffWarm2, MATS.cliffWarm3], 0.8);
  cliffWall(b, 16, -95, 18, 23, 23, [MATS.cliffRed, MATS.cliffRed2, MATS.cliffRed3], -0.8);
  mesa(b, 15, -86, 30, 27, 5, [MATS.cliffRed, MATS.cliffRed2, MATS.cliffRed3]);
  mesa(b, -21, -70, 20, 20, 9, [MATS.cliffWarm, MATS.cliffWarm2, MATS.cliffWarm3]);
  // far range: reads as distance under the haze, never as geometry
  for (let i = 0; i < 5; i++) {
    const fx0 = -70 + i * 34 + (r() - 0.5) * 8;
    b.add(new THREE.CylinderGeometry(16, 26, 30 + r() * 14, 5, 1).translate(fx0, 4, -150 - r() * 30), MATS.cliffCool2());
  }
  telegraph(b, 4.1, -6.5);
  telegraph(b, 4.4, -20);
  telegraph(b, 4.8, -34);
  cactus(b, -4.6, 0, -8.5, 2.1, 3);
  cactus(b, -5.6, 0, -15.5, 1.6, 8);
  cactus(b, 5.4, 0, -24, 1.8, 12);
  // foreground depth cues (these eat the depth of field, like the reference does)
  for (let i = 0; i < 5; i++) {
    const x = -2.4 + r() * 4.8;
    const z = 4.2 + r() * 2.6;
    b.add(new THREE.DodecahedronGeometry(0.16 + r() * 0.12).translate(x, 0.12, z), MATS.rock());
  }
  box(b, -3.3, 0, 6.4, -3.15, 2.6, 6.55, MATS.woodDark()); // near pole edge
  void lux;
}

function buildCanyon(b: Batch, r: () => number, lux: THREE.Group) {
  // deck-level track over an abyss; the whole set lives on a shelf at y=0
  b.add(quad(V(-1.6, -0.02, 8), V(-1.6, -0.02, -14), V(1.6, -0.02, -14), V(1.6, -0.02, 8), 2, 12), MATS.beam());
  track(b, -70, 9, { ballastW: 1.7 });
  trestle(b, -70, -14.2, 0, -30);
  // the far side of the gorge
  box(b, -60, -34, -120, 60, -0.1, -74, MATS.cliffCool(), 6);
  box(b, -60, -34, -78, 60, 2.2, -74, MATS.cliffWarm(), 5);
  box(b, 0, -34, -150, 0.1, 0, -74, MATS.water());
  // water far below
  b.add(quad(V(-90, -27, -150), V(-90, -27, 20), V(90, -27, 20), V(90, -27, -150), 12, 12), MATS.water());
  // walls
  cliffWall(b, -12, -70, 14, 22, 31, [MATS.cliffRed, MATS.cliffRed2, MATS.cliffRed3], 0.7);
  cliffWall(b, 12, -70, 14, 19, 41, [MATS.cliffWarm, MATS.cliffWarm2, MATS.cliffWarm3], -0.7);
  cliffWall(b, -34, -70, 14, 26, 51, [MATS.cliffCool, MATS.cliffCool2], 0.2);
  cliffWall(b, 34, -70, 14, 24, 61, [MATS.cliffCool, MATS.cliffCool2], -0.2);
  mesa(b, -24, -80, 28, 28, 7, [MATS.cliffRed, MATS.cliffRed2, MATS.cliffRed3]);
  // far bridge continuing into the haze
  trestle(b, -72, -62, 0, -30);
  void r;
  void lux;
}

function buildTunnel(b: Batch, r: () => number, lux: THREE.Group) {
  ground(b, MATS.rock(), 16, -80, 14, 0, 4);
  track(b, -80, 10, { ballastW: 2.2 });
  // tunnel bore: ring of angled slabs receding into darkness
  for (let z = 8; z > -46; z -= 2.2) {
    const w = 4.4 + (8 - z) * 0.02;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.16 + (i / 6) * 0.68);
      const x = Math.cos(a) * w;
      const y = Math.sin(a) * (w * 0.92);
      box(b, x - 0.5, y - 0.5, z - 0.4, x + 0.5, y + 0.5, z + 0.4, MATS.cliffRed(), 1.5);
    }
    box(b, -w - 1.4, -0.2, z - 0.5, -w + 0.4, 4.6, z + 0.5, MATS.cliffWarm(), 2);
    box(b, w - 0.4, -0.2, z - 0.5, w + 1.4, 4.6, z + 0.5, MATS.cliffWarm(), 2);
  }
  // portal mouth behind camera
  box(b, -8, 0, 9.4, 8, 9, 10.4, MATS.rock(), 3);
  for (let i = 0; i < 6; i++) box(b, -6 + i * 2, 0, 8.2, -5.2 + i * 2, 7.2, 9.4, MATS.cliffRed(), 2);
  void r;
  void lux;
}

function buildStation(b: Batch, r: () => number, lux: THREE.Group) {
  ground(b, MATS.rock, 30, -70, 16, 0, 4);
  // platform slab
  box(b, -7.5, 0, -22, 3.4, 0.42, 10, MATS.rock(), 2);
  // track beyond the platform edge
  track(b, -70, 12, { ballastW: 2.4 });
  // canopy
  for (let z = 6; z > -20; z -= 4) {
    box(b, -2.4 - 0.1, 0.42, z - 0.1, -2.4 + 0.1, 4.3, z + 0.1, MATS.metal());
    box(b, -2.4, 4.2, z - 0.12, -2.2, 4.42, z + 0.12, MATS.metal());
  }
  box(b, -7.4, 4.3, -21, 0.4, 4.46, 9, MATS.woodDark(), 2);
  box(b, -7.6, 4.46, -21.2, 0.6, 4.56, 9.2, MATS.wood());
  // back wall with arcade windows
  box(b, -8.2, 0, -22, -7.4, 5.6, 9, MATS.wall(), 2);
  for (let z = 4; z > -18; z -= 4.6) {
    box(b, -7.5, 1.6, z - 1.1, -7.35, 4.2, z + 1.1, MATS.cloth());
    box(b, -7.6, 1.5, z - 1.25, -7.35, 1.62, z + 1.25, MATS.woodDark());
  }
  // benches + lamps
  for (let z = -2; z > -16; z -= 5.5) {
    box(b, -5.6, 0.42, z, -3.6, 0.5, z + 0.5, MATS.woodDark());
    box(b, -5.6, 0.5, z, -5.45, 0.95, z + 0.5, MATS.woodDark());
    box(b, -4.7, 0.5, z + 0.2, -4.6, 2.6, z + 0.3, MATS.metal());
    box(b, -4.85, 2.6, z + 0.05, -4.45, 2.85, z + 0.45, MATS.gold());
  }
  // station name sign
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: makeSignTex("RED MESA", "STATION") }));
  sign.position.set(-2.2, 3.6, -19.9);
  sign.layers.set(NOINK);
  lux.add(sign);
  // departure board
  const dep = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshBasicMaterial({ map: makeSignTex("CLICKETY", "CLACK LINE 1893") }));
  dep.position.set(-7.3, 2.6, 1.4);
  dep.rotation.y = Math.PI / 2;
  dep.layers.set(NOINK);
  lux.add(dep);
  // the train, breathing in the background
  box(b, 4.6, 0.2, -34, 8.2, 4.2, 8, MATS.metal(), 3);
  box(b, 4.4, 3.9, -34, 8.4, 4.6, 8, MATS.metalWarm(), 4);
  for (let z = 6; z > -32; z -= 3.1) {
    box(b, 4.5, 1.1, z - 0.55, 4.62, 2.6, z + 0.55, MATS.black());
    box(b, 4.5, 3.0, z - 0.75, 4.6, 3.6, z + 0.75, MATS.gold());
  }
  box(b, 4.35, 0.2, -34, 4.45, 4.3, 8, MATS.woodDark());
  barrel(b, -1.2, 0.42, -9);
  barrel(b, -0.9, 0.42, -10.2);
  crate(b, -1.6, 0.42, -13);
  crowdTex(6, 3);
  card(lux, crowdTex(6, 3, false), 4.4, 2.2, -4.6, 1.5, -17.5);
  card(lux, crowdTex(4, 9, false), 3.4, 1.7, -5.0, 1.2, -11.5);
  void r;
}

function buildOffice(b: Batch, r: () => number, lux: THREE.Group) {
  // wood-panelled boss office: back wall, window, desk, globe, rug
  box(b, -6, 0, -9, 6, 5.2, -8.6, MATS.woodDark(), 1.5);
  box(b, -6, 0, -9, -5.6, 5.2, 8, MATS.woodDark(), 1.5);
  box(b, 5.6, 0, -9, 6, 5.2, 8, MATS.woodDark(), 1.5);
  b.add(quad(V(-6, 0, 8), V(-6, 0, -9), V(6, 0, -9), V(6, 0, 8), 4, 6), MATS.wood());
  b.add(quad(V(-6, 4.6, 8), V(-6, 4.6, -9), V(6, 4.6, -9), V(6, 4.6, 8), 3, 5), MATS.wall());
  // floor planks run across the room
  for (let z = 7.6; z > -8.6; z -= 0.42) box(b, -5.6, 0, z - 0.01, 5.6, 0.01, z + 0.39, MATS.wood());
  // window with warm afternoon light
  box(b, 1.1, 1.5, -8.58, 4.6, 4.1, -8.5, MATS.cloth());
  box(b, 2.75, 1.5, -8.5, 2.95, 4.1, -8.45, MATS.woodDark());
  box(b, 1.1, 2.75, -8.5, 4.6, 2.95, -8.45, MATS.woodDark());
  // map + framed charter
  const map = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), new THREE.MeshBasicMaterial({ map: posterTex("THE RAILROAD", "MESA COUNTY 1893", "#e8dcc0", "#4a3a2a") }));
  map.position.set(-2.4, 3.1, -8.55);
  map.layers.set(NOINK);
  lux.add(map);
  // desk
  box(b, -2.2, 0, -3.2, 2.2, 0.12, -1.6, MATS.woodDark(), 1);
  box(b, -2.1, 0.12, -3.1, 2.1, 1.02, -1.7, MATS.wood(), 1);
  box(b, -2.25, 1.02, -3.25, 2.25, 1.12, -1.55, MATS.woodDark(), 1);
  // desk props
  box(b, -0.5, 1.12, -2.9, 0.5, 1.3, -2.4, MATS.cloth()); // papers
  box(b, 1.1, 1.12, -2.9, 1.45, 1.55, -2.55, MATS.metalWarm()); // inkwell
  box(b, -1.8, 1.12, -2.6, -1.2, 1.6, -2.2, MATS.woodDark()); // ledger
  // chair behind
  box(b, -0.55, 0, -4.3, 0.55, 0.55, -3.4, MATS.woodDark());
  box(b, -0.6, 0.55, -4.5, 0.6, 1.9, -4.2, MATS.woodDark());
  // bookshelf
  box(b, -5.5, 0, -8.4, -3.4, 3.2, -7.9, MATS.woodDark(), 1);
  for (let i = 0; i < 4; i++) {
    const y = 0.4 + i * 0.72;
    box(b, -5.45, y, -8.3, -3.45, y + 0.06, -7.95, MATS.wood());
    for (let k = 0; k < 7; k++) {
      const bw = 0.1 + r() * 0.08;
      box(b, -5.4 + k * 0.27, y + 0.06, -8.28, -5.4 + k * 0.27 + bw, y + 0.06 + 0.42 + r() * 0.12, -8.0, lam("book" + (k % 4), () => ({ color: ["#7a2f2f", "#2f4a6a", "#4a6a3a", "#5e4a2a"][k % 4] })));
    }
  }
  // rug + globe
  box(b, -2.6, 0.01, -4.6, 2.6, 0.03, 0.4, MATS.carpet());
  b.add(new THREE.SphereGeometry(0.42, 20, 14).translate(3.3, 1.35, -3.4), lam("globeBlue", () => ({ color: "#3f6f96" })));
  box(b, 3.05, 0, -3.65, 3.55, 0.95, -3.15, MATS.woodDark());
  void r;
}

function buildStreet(b: Batch, r: () => number, lux: THREE.Group) {
  ground(b, MATS.sand, 40, -70, 16, 0, 8);
  // boardwalk + two rows of shopfronts
  for (const s of [-1, 1]) {
    const x = s * 5.4;
    box(b, s > 0 ? x : x - 2.2, 0, -46, s > 0 ? x + 2.2 : x, 0.28, 12, MATS.wood());
    for (let z = 10; z > -46; z -= 6.4) {
      const h = 5.2 + r() * 1.8;
      const d = 6.2;
      box(b, s > 0 ? x : x - 9, 0.28, z - d, s > 0 ? x + 9 : x, h, z, MATS.woodDark(), 2);
      box(b, s > 0 ? x : x - 9.2, h - 0.4, z - d - 0.2, s > 0 ? x + 9.2 : x, h, z, MATS.wall(), 2);
      // porch posts
      for (let k = 0; k < 3; k++) box(b, s * (5.4 - k * 0.001) - 0.08, 0.28, z - 0.4 - k * 2.4, s * (5.4 - k * 0.001) + 0.08, 3.2, z - 0.24 - k * 2.4, MATS.wood());
      // windows
      box(b, s > 0 ? x - 0.06 : x - 0.02, 1.1, z - d * 0.7, s > 0 ? x + 0.06 : x + 0.02, 2.6, z - d * 0.25, MATS.cloth());
      // awning
      box(b, s * 4.2, 3.1, z - d, s * 5.5, 3.25, z - 0.6, MATS.woodDark());
    }
    // hitching rails and barrels
    for (let z = 4; z > -30; z -= 9) {
      box(b, s * 4.2, 0, z, s * 4.28, 1.0, z + 0.08, MATS.woodDark());
      box(b, s * 3.6, 0, z + 2.0, s * 3.68, 1.0, z + 2.08, MATS.woodDark());
      box(b, s * 3.55, 0.95, z, s * 4.25, 1.03, z + 2.1, MATS.woodDark());
    }
  }
  // far end of the street closes with a town hall block
  box(b, -14, 0, -52, 14, 9, -46, MATS.woodDark(), 3);
  box(b, -3, 9, -52, 3, 12, -48, MATS.wood(), 2);
  barrel(b, 3.9, 0, 2.2);
  barrel(b, 4.3, 0, 1.6);
  crate(b, -4.1, 0, -6.4);
  cactus(b, 7.5, 0, -14, 2.6, 4);
  for (let i = 0; i < 6; i++) box(b, -4.6 + r() * 9.2, 0, 8 + r() * 2, -4.5 + r() * 9.2, 0.06, 8.2 + r() * 2, MATS.rock());
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), new THREE.MeshBasicMaterial({ map: posterTex("GRAND HOTEL", "ROOMS 50¢", "#efe2c4", "#2a2a2a") }));
  sign.position.set(5.32, 3.4, -8);
  sign.rotation.y = -Math.PI / 2;
  sign.layers.set(NOINK);
  lux.add(sign);
  card(lux, crowdTex(5, 12, false), 3.6, 1.8, -3.6, 1.2, -30);
  void r;
}

function buildBoardroom(b: Batch, r: () => number, lux: THREE.Group) {
  box(b, -9, 0, -14, 9, 7, -13.4, MATS.wall(), 2);
  box(b, -9, 0, -14, -8.4, 7, 10, MATS.wall(), 2);
  box(b, 8.4, 0, -14, 9, 7, 10, MATS.wall(), 2);
  b.add(quad(V(-9, 0, 10), V(-9, 0, -14), V(9, 0, -14), V(9, 0, 10), 6, 8), MATS.wood());
  b.add(quad(V(-9, 6.6, 10), V(-9, 6.6, -14), V(9, 6.6, -14), V(9, 6.6, 10), 4, 6), MATS.cloth());
  // carpet runner
  box(b, -1.7, 0.01, -12, 1.7, 0.03, 8, MATS.carpet());
  // big banner: the plan's title is painted here (procedural text, no assets)
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.9), new THREE.MeshBasicMaterial({ map: makeSignTex("FIRST LINE IN", "GETS IT ALL") }));
  banner.position.set(0, 5.1, -13.35);
  banner.layers.set(NOINK);
  lux.add(banner);
  // long table
  box(b, -3.2, 0, -8, 3.2, 0.12, 0.2, MATS.woodDark(), 1);
  box(b, -3.1, 0.12, -7.9, 3.1, 1.0, 0.1, MATS.wood(), 1);
  box(b, -3.3, 1.0, -8.1, 3.3, 1.1, 0.3, MATS.woodDark(), 1);
  // chairs all round
  for (let i = 0; i < 5; i++) {
    const z = -6.6 + i * 1.7;
    box(b, -4.3, 0, z, -3.4, 0.55, z + 0.9, MATS.woodDark());
    box(b, -4.4, 0.55, z, -4.2, 1.6, z + 0.9, MATS.woodDark());
    box(b, 3.4, 0, z, 4.3, 0.55, z + 0.9, MATS.woodDark());
    box(b, 4.2, 0.55, z, 4.4, 1.6, z + 0.9, MATS.woodDark());
  }
  // conference clutter
  for (let i = 0; i < 4; i++) box(b, -2.6 + i * 1.5, 1.1, -5.2, -1.9 + i * 1.5, 1.2, -4.6, MATS.cloth());
  box(b, 1.6, 1.1, -3.2, 2.2, 1.5, -2.6, MATS.metalWarm());
  // chandelier
  box(b, -0.9, 5.4, -4.7, 0.9, 5.55, -4.3, MATS.gold());
  for (let i = 0; i < 5; i++) box(b, -1.0 + i * 0.5, 5.1, -4.6, -0.86 + i * 0.5, 5.4, -4.4, MATS.cloth());
  // flags behind the table
  for (const s of [-1, 1]) {
    box(b, s * 4.2 - 0.05, 0, -12.6, s * 4.2 + 0.05, 6.2, -12.5, MATS.woodDark());
    box(b, s * 4.2, 4.6, -12.4, s * 4.2 + s * 1.6, 6.1, -12.3, lam("flagRed", () => ({ color: "#a2263a" })));
  }
  void r;
  void crowdTex;
}

function buildAerial(b: Batch, r: () => number, lux: THREE.Group) {
  // top-down canyon: river ribbon, terraced mesas, a toy-like trestle
  b.add(quad(V(-60, 0, -60), V(-60, 0, 40), V(60, 0, 40), V(60, 0, -60), 12, 12), MATS.cliffWarm());
  b.add(quad(V(-9, 0.4, -60), V(-11, 0.4, 40), V(9, 0.4, 40), V(7, 0.4, -60), 4, 12), MATS.water());
  box(b, -9.6, -0.2, -60, -8.4, 0.5, 40, MATS.rock());
  box(b, 8.4, -0.2, -60, 9.6, 0.5, 40, MATS.rock());
  for (let i = 0; i < 8; i++) {
    const z = 30 - i * 11;
    cliffWall(b, -14, z - 6, z, 3.4, 100 + i, [MATS.cliffRed, MATS.cliffRed2], 0.1);
    cliffWall(b, 14, z - 6, z, 3.0, 200 + i, [MATS.cliffWarm, MATS.cliffWarm2], -0.1);
  }
  mesa(b, -26, -10, 20, 7, 13, [MATS.cliffRed, MATS.cliffRed2]);
  mesa(b, 24, -30, 16, 6, 17, [MATS.cliffWarm, MATS.cliffWarm2]);
  // deck + bridge over the river, viewed from above
  box(b, -6, 0.55, -18, 6, 0.72, -14, MATS.wood());
  track(b, -19, -13, { ballastW: 1.6 });
  for (let x = -5; x <= 5; x += 1.6) box(b, x, 0.3, -17.6, x + 0.1, 0.55, -14.4, MATS.beam());
  // rail approach lines
  box(b, -1.0, 0.5, -60, -0.86, 0.56, -19, MATS.metal());
  box(b, 0.86, 0.5, -60, 1.0, 0.56, -19, MATS.metal());
  box(b, -1.0, 0.5, -13, -0.86, 0.56, 40, MATS.metal());
  box(b, 0.86, 0.5, -13, 1.0, 0.56, 40, MATS.metal());
  void r;
  void lux;
}

function buildDesert(b: Batch, r: () => number, lux: THREE.Group) {
  ground(b, MATS.sand(), 80, -100, 20, 0, 10);
  // dunes: low angular ridges
  for (let i = 0; i < 7; i++) {
    const x = -30 + r() * 60;
    const z = -60 + r() * 50;
    const w = 14 + r() * 20;
    b.add(new THREE.SphereGeometry(1, 14, 8).scale(w, 2 + r() * 2.4, w * 0.6).translate(x, -0.2, z), MATS.sand());
  }
  mesa(b, -16, -70, 22, 14, 21, [MATS.cliffRed, MATS.cliffRed2]);
  mesa(b, 22, -86, 18, 11, 27, [MATS.cliffWarm, MATS.cliffWarm2]);
  cactus(b, -3.2, 0, -5.5, 2.4, 31);
  cactus(b, 4.4, 0, -9, 1.7, 33);
  // lone shack
  box(b, 3.6, 0, -2.2, 5.6, 2.4, -0.2, MATS.woodDark(), 1);
  box(b, 3.5, 2.4, -2.4, 5.7, 2.5, 0.0, MATS.wood(), 1);
  box(b, 4.3, 0, 0.0, 4.9, 1.9, 0.2, MATS.woodDark());
  telegraph(b, -5.4, -4);
  for (let i = 0; i < 8; i++) box(b, -6 + r() * 12, 0, 6 + r() * 3, -5.8 + r() * 12, 0.04, 6.2 + r() * 3, MATS.rock());
  void lux;
}

/* -------------------------------------------------------------- zone assembly */

export const ZONE_SPACING = 120;

export function buildZone(name: SetName, variant: number, _light: LightMode): THREE.Group {
  const g = new THREE.Group();
  const b = new Batch();
  const r = rng((variant % 9973) + name.length * 131 + 7);
  const lux = new THREE.Group(); // unlit cards (signs, crowds)

  switch (name) {
    case "canyon":
      buildCanyon(b, r, lux);
      break;
    case "tunnel":
      buildTunnel(b, r, lux);
      break;
    case "station":
      buildStation(b, r, lux);
      break;
    case "office":
      buildOffice(b, r, lux);
      break;
    case "street":
      buildStreet(b, r, lux);
      break;
    case "boardroom":
      buildBoardroom(b, r, lux);
      break;
    case "aerial":
      buildAerial(b, r, lux);
      break;
    case "desert":
      buildDesert(b, r, lux);
      break;
    case "rails":
    default:
      buildRails(b, r, lux);
      break;
  }
  // a couple of ambient trees for the outdoor sets keeps silhouettes varied
  if (["street", "desert", "station"].includes(name)) {
    addCartoonVeg(b, "round", -9.5, 0, -12, 5.2, 17 + (variant % 7));
    addCartoonVeg(b, "tall", 10.5, 0, -18, 6.0, 29 + (variant % 5));
  }
  b.build(g, true);
  g.add(lux);
  return g;
}

/** palette hook so the plan can tint a whole set (kept tiny on purpose) */
export const GROUND_Y = 0;
export const RAIL_INK = INK;
export const HAZARD = hazardStripeHD;
export const WATER = waterTex;
export const STONE = stone;
export { rep };
