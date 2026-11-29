import React from "react";
import { Composition } from "remotion";
import { CaptionsOnlyComposition, ShortComposition } from "./ShortComposition";
import { FPS, H, TOTAL, W } from "./scene/story";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="MainShort"
      component={ShortComposition}
      durationInFrames={TOTAL}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="CaptionsOverlay"
      component={CaptionsOnlyComposition}
      durationInFrames={TOTAL}
      fps={FPS}
      width={W}
      height={H}
    />
  </>
);
