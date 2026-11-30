import React, { useLayoutEffect, useMemo, useRef } from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from "postprocessing";
import { CaptionsOverlay } from "./CaptionsOverlay";
import { GRADE_DAY2, GradeEffect, gradeFor } from "./engine/grade";
import { InkPass } from "./engine/ink";
import { GrainEffect, LensBlur } from "./engine/lensblur";
import { ENABLE_AUDIO, SHOW_CAPTIONS, camAt, dofAt, focusAt, lightAt, shotAt } from "./scene/story";
import { WorldScene } from "./scene/world";

/**
 * QUALITY=fast renders without the bloom/DOF pass — for CPU-only machines
 * (Colab without GPU) where the physically-based passes cost more than they give.
 */
const FAST = process.env.RENDER_QUALITY === "fast";

const SceneRig: React.FC<{ world: WorldScene }> = ({ world }) => {
  const { gl, scene, camera, size } = useThree();
  const frame = useCurrentFrame();
  const focusVec = useRef(new THREE.Vector3());
  const camFwd = useRef(new THREE.Vector3());

  const pipeline = useMemo(() => {
    const comp = new EffectComposer(gl, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 0,
    });
    const render = new RenderPass(scene, camera);
    const ink = new InkPass(scene, camera as THREE.PerspectiveCamera);
    const lens = new LensBlur({ maxCoC: 22, nearScale: 1.2 });
    const bloom = new BloomEffect({ luminanceThreshold: 1.0, intensity: 0.44, mipmapBlur: true });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL });
    const grade = new GradeEffect(GRADE_DAY2);
    const grain = new GrainEffect({ amount: 0.006, cellPx: 1.2 });

    comp.addPass(render);
    comp.addPass(ink);
    if (FAST) {
      comp.addPass(new EffectPass(camera, tone, grade, grain));
    } else {
      comp.addPass(new EffectPass(camera, lens.pre));
      comp.addPass(new EffectPass(camera, lens.main, bloom, tone, grade, grain));
    }
    comp.setSize(size.width, size.height);
    return { comp, ink, lens, bloom, grade, grain };
  }, [gl, scene, camera, size.width, size.height]);

  useLayoutEffect(() => {
    if (!scene.children.includes(world.root)) scene.add(world.root);
    const cam = camera as THREE.PerspectiveCamera;
    world.update(frame, cam, scene);

    const shot = shotAt(frame);
    focusVec.current.set(...focusAt(frame)).sub(cam.position);
    cam.getWorldDirection(camFwd.current);
    const focusDist = Math.max(1.0, focusVec.current.dot(camFwd.current));

    if (!FAST) {
      pipeline.lens.focus = focusDist;
      pipeline.lens.cInf = dofAt(frame).cInf;
      pipeline.bloom.intensity = lightAt(frame) === "golden" ? 0.58 : 0.42;
    }
    gradeFor(pipeline.grade, lightAt(frame));
    pipeline.grain.seed = frame;
    void shot;
    void camAt;
  }, [frame, world, scene, camera, pipeline]);

  useFrame(() => {
    pipeline.comp.render();
  }, 1);

  return null;
};

export const ShortComposition: React.FC = () => {
  const { width, height } = useVideoConfig();
  const world = useMemo(() => new WorldScene(), []);

  return (
    <AbsoluteFill style={{ backgroundColor: "#141822" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        dpr={1}
        gl={{
          antialias: false,
          stencil: false,
          powerPreference: "high-performance",
          toneMappingExposure: 1.0,
        }}
        camera={{ fov: 40, near: 0.12, far: 1600, position: [0, 1.2, 5] }}
      >
        <SceneRig world={world} />
      </ThreeCanvas>

      {SHOW_CAPTIONS && <CaptionsOverlay />}
      {ENABLE_AUDIO && <Audio src={staticFile("audio/mix.wav")} />}
    </AbsoluteFill>
  );
};

export const CaptionsOnlyComposition: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: "transparent" }}>
    {SHOW_CAPTIONS && <CaptionsOverlay />}
  </AbsoluteFill>
);
