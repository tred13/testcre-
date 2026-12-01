import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { glSettings } from "./gl-options.mjs";
import os from "node:os";
import { mkdirSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
let entry = "src/index.ts";
let compId = process.env.COMP_ID || "MainShort";
let outFile = "out/video_raw.mp4";
let scale = 1;
const cores = Math.max(1, os.cpus().length);
// Measured on a free Colab T4 (2 cores): one worker beat two by 16% (37.9s vs
// 44.1s per 120 frames), because two pages fight over the same two cores while
// the GPU submits serially. Above that, two workers pay off again.
let concurrency = cores > 2 ? 2 : 1;
let frameRange = null;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--entry" && args[i + 1]) entry = args[++i];
  else if (a === "--comp" && args[i + 1]) compId = args[++i];
  else if (a === "--out" && args[i + 1]) outFile = args[++i];
  else if (a === "--scale" && args[i + 1]) scale = Number(args[++i]) || 1;
  else if (a === "--concurrency" && args[i + 1]) concurrency = Math.max(1, Number(args[++i]) || 2);
  else if (a === "--frames" && args[i + 1]) {
    const [a0, a1] = String(args[++i]).split("-").map(Number);
    if (Number.isFinite(a0) && Number.isFinite(a1)) frameRange = [a0, a1];
  }
}

// Software rendering on a CPU-only box (Colab, small laptops) can take well over
// the 30s default just to build a heavy set for the first frame, which aborts the
// whole render. Give the page room and let slow machines raise it further.
const timeoutInMilliseconds = Number(process.env.RENDER_TIMEOUT_MS) || 300000;

// Remotion refuses a concurrency above the core count and aborts the render.
// Clamp it here so a GPU box with two cores (a free Colab T4) still renders.
if (concurrency > cores) {
  console.log(`[render] concurrency ${concurrency} > ${cores} cores: using ${cores}`);
  concurrency = cores;
}

const outputLocation = path.resolve(outFile);
mkdirSync(path.dirname(outputLocation), { recursive: true });

const { gl, chromeMode, flags } = glSettings();
console.log(`Renderer: gl=${gl} chromeMode=${chromeMode}`);

console.log(`Bundling ${compId} from ${entry}...`);
const t0 = Date.now();
const serveUrl = await bundle({
  entryPoint: path.resolve(entry),
  webpackOverride: (cfg) => cfg,
});

const composition = await selectComposition({
  serveUrl,
  id: compId,
  timeoutInMilliseconds,
  chromeMode,
  chromiumOptions: { gl, flags },
});

console.log(
  `Rendering ${composition.id}: ${composition.width}x${composition.height} @ ${composition.fps}fps, ${composition.durationInFrames} frames`,
);

let lastLoggedPct = -5;
await renderMedia({
  composition,
  serveUrl,
  codec: "h264",
  crf: 14,
  scale,
  pixelFormat: "yuv420p",
  outputLocation,
  overwrite: true,
  muted: true,
  timeoutInMilliseconds,
  ...(frameRange ? { frameRange } : {}),
  concurrency,
  chromeMode,
  chromiumOptions: { gl, flags },
  onProgress: ({ progress, renderedFrames, encodedFrames }) => {
    const pct = Math.floor(progress * 100);
    if (pct >= lastLoggedPct + 5 || pct === 100) {
      lastLoggedPct = pct;
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(
        `[${elapsed}s] ${pct}% (rendered=${renderedFrames}/${composition.durationInFrames}, encoded=${encodedFrames})`,
      );
    }
  },
});

console.log(`Done -> ${outputLocation} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
