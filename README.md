# testcr

A **script-driven** vertical animated explainer (9:16, 720×1280, 30 fps) in the
"flat ink characters inside a 3D toon world" style: textured 3D sets, wide
low-slung cameras that creep forward, warm/cool complementary grade, film grain,
2.5-word captions, a real score and SFX, and a Chatterbox narrator.

You never animate anything. You write `public/plan.json`; the template does the rest.

```
plan.json ──► compile-plan.mjs ──► story.json (strict IR) ──► Remotion + Three.js ──► MP4
                    ▲                     ▲
              gen_voice.py          make_audio.py
          (Chatterbox, seed 42)   (score + SFX + -15 LUFS)
```

## Quick start

```bash
npm install
pip install chatterbox-tts numpy scipy      # voice stage
python scripts/selfcheck.py                 # preflight, prints READY
python scripts/build.py                     # voice → timing → score → render → mp4
```

Output: `out/short.mp4`. Draft it fast on a CPU-only machine:

```bash
python scripts/build.py --quality fast --scale 0.5 --skip-voice
python scripts/build.py --stills 30,480     # two frames, no render
```

`index.html` is a static contact sheet of everything `compile-plan.mjs` produced:
serve the repo (`python3 -m http.server 3000`) and open `http://127.0.0.1:3000/` — it
reads `public/story.json` and plays `out/short.mp4` when it exists. `npm run dev`
opens the live Remotion studio instead, which needs the browser and a machine with a GPU
or the CPU fallback.

## Colab

Open `colab/testcr_render.ipynb`, pick a GPU runtime, run the cells. It clones the
repo, installs, writes your `plan.json`, renders and offers the MP4 for download.
The GPU is used by the voice stage. For the picture, `setup.sh` installs the NVIDIA
EGL/Vulkan libraries and downloads Chrome for Testing, and `build.py` asks
`chrome://gpu` before rendering — a software (SwiftShader) status is reported as
such instead of being mistaken for a GPU run. `bash colab/setup.sh` is the same
setup for any fresh Linux box.

## What a script looks like

```json
{
  "title": "Why Perfect Railroads Don't Work",
  "characters": [{ "id": "hero", "outfit": "railman" }, { "id": "boss", "outfit": "boss" }],
  "shots": [
    { "set": "rails", "camera": "low-push", "light": "day",
      "cast": [{ "id": "hero", "at": "center", "act": "walk" }],
      "text": "In eighteen ninety-three, one man laid the straightest track in the West." }
  ]
}
```

Length comes from the script: a shot lasts as long as its line plus a 1.15 s tail.
`"targetSec": 15` at the top level holds the **last** shot open until the piece
reaches that length — a stopgap for judging a one-line script, since the held tail
repeats one shot rather than adding new ones. Off by default.

Full schema and vocabulary: `prompts/script_writer.md` (also the exact prompt to give
a model). A 14-shot working example: `examples/plan.example.json`.

## Why one file is enough

`scripts/compile-plan.mjs` is the guard rail. It never throws on creative input:
unknown `set`/`camera`/`act`/`expr`/`outfit` are mapped to the nearest known value
with a printed warning, missing cast/light/effects are filled, a bare array of shots
is accepted, and frames are derived from the measured narration. The renderer only
reads the resulting `public/story.json`, whose every field is required — so a weak
model cannot produce a broken render, only a less interesting one.

The camera offsets are measured from the ground under the subject, focus always
lands on the face, and every shot reseeds deterministically: same plan + seed 42 =
same film, bit for bit.

## Set / camera vocabulary

Sets: `rails` `canyon` `tunnel` `station` `office` `street` `boardroom` `aerial` `desert`.
Cameras: `low-push` `establish` `profile` `tele` `crane` `orbit` `topdown` `dutch`
`closeup` `whip` `static`. Acts, expressions and outfits are listed in the prompt file.

## Voice

`scripts/gen_voice.py` uses **Chatterbox** with its default voice and `seed: 42`
(override in `plan.json → voice`). Each line is generated separately so the shot
lengths are measured, not guessed: the film's timing comes from the narration.

The repo ships `public/audio/voice.wav` + `words.json` for the example script, so a
fresh clone renders with sound even before Chatterbox is installed. If the TTS step
fails and the bundled narration matches `plan.json`, the build uses it and carries on;
if the script changed, it stops rather than putting old narration under new captions.

## Performance

| machine | 60 s film |
| --- | --- |
| Colab T4, `RENDER_GL=angle-egl` (chrome-for-testing), full quality | ~8–15 min |
| Colab T4 without the NVIDIA GL/Vulkan libs (SwiftShader) | hours (use `--quality fast --scale 0.5` for drafts) |
| 4 CPU, SwiftShader, full quality | hours (use `--quality fast --scale 0.5` for drafts) |

`--quality fast` drops the bloom + depth-of-field passes; the ink, grade and grain
stay, so drafts still look like the finished film.

Remotion gives a frame 30 s to build before it gives up, which a heavy interior set
on a CPU-only machine can exceed. The render scripts therefore wait 180 s by default;
set `RENDER_TIMEOUT_MS=300000` (or higher) for a very slow box.

## Layout

```
public/plan.json        the script — the only file a model writes
scripts/compile-plan.mjs  plan → strict story IR (auto-fixing validator)
scripts/gen_voice.py    Chatterbox narration + word timing
scripts/make_audio.py   story-driven score, cut SFX, -15 LUFS master
scripts/build.py        one command for the whole chain
scripts/selfcheck.py    preflight: deps, plan, assets
src/scene/              sets (9), cast (14 outfits), camera grammar, world
src/engine/             renderer: ink, grade, lens blur, toon characters, DSP
```

See `THIRD-PARTY.md` for the MIT code this template is built on.
