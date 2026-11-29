import * as THREE from "three";
import { DustField, LightShafts } from "../engine/atmosphere";
import { Actor, Fx, Pool } from "../engine/billboard";
import { WorldBase } from "../engine/worldBase";
import { stageCast } from "./cast";
import { buildZone, ZONE_SPACING } from "./sets";
import { FPS, SHOTS, STORY, camAt, shotAt } from "./story";

/**
 * WorldScene — the set.
 *
 * All zones are built up-front and parked on their own slab of empty space.
 * Each frame we switch on exactly one zone, drop the camera inside it, and
 * stage the cast. No loading, no popping, no crossfades: the reference films
 * cut hard, and a hard cut is also the cheapest thing to render.
 */
export class WorldScene extends WorldBase {
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private dust: DustField;
  private shafts: LightShafts;
  private zones: THREE.Group[] = [];
  private zoneBase: THREE.Vector3[] = [];

  constructor() {
    super();
    const R = this.root;

    STORY.zones.forEach((z, i) => {
      const g = buildZone(z.name, z.variant, z.light);
      g.position.set(i * ZONE_SPACING, 0, 0);
      g.visible = false;
      R.add(g);
      this.zones.push(g);
      this.zoneBase.push(new THREE.Vector3(i * ZONE_SPACING, 0, 0));
    });

    this.dust = new DustField(R, { count: 64, center: [0, 2.4, -1.5], span: [11, 4.2, 14], seed: 11 });
    this.shafts = new LightShafts(R, [
      { pos: [1.6, 5.8, -2.5], rot: [0.18, 0.0, -0.58], length: 8.5, radius: 1.5, opacity: 0.07 },
      { pos: [-1.4, 5.2, -5.5], rot: [0.15, 0.0, -0.55], length: 8.0, radius: 1.3, opacity: 0.06 },
    ]);

    for (let i = 0; i < 8; i++) this.actors.push(new Actor(R));
    for (let i = 0; i < 26; i++) this.fxs.push(new Fx(R));
  }

  update(frame: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene): THREE.Vector3 {
    const shot = shotAt(frame);
    const base = this.zoneBase[shot.zone] ?? this.zoneBase[0];

    // ---- zones -------------------------------------------------------------
    this.zones.forEach((z, i) => {
      z.visible = i === shot.zone;
    });

    // ---- camera ------------------------------------------------------------
    const c = camAt(frame);
    cam.position.set(c.pos[0] + base.x, c.pos[1] + base.y, c.pos[2] + base.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(c.look[0] + base.x, c.look[1] + base.y, c.look[2] + base.z);
    cam.rotateZ(c.roll);
    cam.fov = c.fov;
    cam.near = 0.12;
    cam.far = 1600;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    // ---- light -------------------------------------------------------------
    const midF = Math.round((shot.a + shot.b) * 0.5);
    const mid = camAt(midF);
    const focus = new THREE.Vector3(c.look[0] + base.x, c.look[1] + base.y, c.look[2] + base.z);
    this.applyLightingAndAtmosphere(
      shot.id,
      shot.light.light,
      cam,
      scene,
      focus,
      [mid.pos[0] + base.x, mid.pos[1] + base.y, mid.pos[2] + base.z],
      [mid.look[0] + base.x, mid.look[1] + base.y, mid.look[2] + base.z]
    );

    // ---- haze --------------------------------------------------------------
    // The presets are tuned for 300 m Blender corridors; our sets are 90 m deep, so
    // the veil has to start much closer or the far cliff reads as a flat wall.
    const light = shot.light.light;
    if (light === "day") { this.fog.near = 16; this.fog.far = 210; }
    if (light === "golden") { this.fog.near = 14; this.fog.far = 185; }
    if (light === "night") { this.fog.near = 12; this.fog.far = 150; }
    if (light === "interior") { this.fog.near = 7; this.fog.far = 40; }
    scene.fog = this.fog;

    // ---- atmosphere --------------------------------------------------------
    const t = frame / FPS;
    const dusty = shot.fx.includes("dust") && shot.light.light !== "interior";
    this.dust.points.position.set(base.x, 0, base.z);
    this.dust.update(t, dusty);
    this.shafts.group.position.set(base.x, 0, base.z);
    this.shafts.setVisible(
      shot.fx.includes("shafts") || shot.light.light === "golden",
      shot.light.light === "golden" ? 0.85 : 0.6
    );

    // ---- cast --------------------------------------------------------------
    stageCast({
      frame,
      shot,
      light: shot.light.light,
      cam,
      pool: this.pool,
      actors: this.actors,
      fxs: this.fxs,
      base,
    });

    return focus;
  }
}

export const SHOT_LIST = SHOTS;
