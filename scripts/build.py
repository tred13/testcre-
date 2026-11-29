#!/usr/bin/env python3
"""
build.py — one command, whole film.

  python scripts/build.py                 # voice -> timing -> score -> render -> mux
  python scripts/build.py --skip-voice    # re-use the existing voice.wav (fast iteration)
  python scripts/build.py --skip-render   # audio + timing only
  python scripts/build.py --quality fast  # drop bloom/DOF (CPU-only machines)
  python scripts/build.py --scale 0.5     # half-res draft
  python scripts/build.py --stills 30,120 # render two test frames and stop

Everything is idempotent: same plan.json + same seed = same film.
"""
import argparse
import os
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "out")


def run(cmd, env=None):
    print(f"\n$ {' '.join(cmd)}", flush=True)
    e = dict(os.environ)
    if env:
        e.update(env)
    t0 = time.time()
    p = subprocess.run(cmd, cwd=ROOT, env=e)
    if p.returncode != 0:
        sys.exit(f"\n[build] step failed ({p.returncode}): {' '.join(cmd)}")
    print(f"  done in {time.time() - t0:.1f}s", flush=True)


def has_voice():
    return os.path.exists(os.path.join(ROOT, "public", "audio", "voice.wav"))


def mux(video, audio, out, scale=1.0):
    ff = shutil.which("ffmpeg")
    if not ff:
        print("[build] ffmpeg not found — raw video has no audio track.")
        return
    print(f"\n$ ffmpeg mux -> {out}", flush=True)
    subprocess.run(
        [
            ff, "-y", "-hide_banner", "-loglevel", "error",
            "-i", video, "-i", audio,
            "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
            "-shortest", "-movflags", "+faststart", out,
        ],
        cwd=ROOT,
        check=True,
    )
    size = os.path.getsize(out) / 1e6
    print(f"[build] {os.path.relpath(out, ROOT)}  ({size:.1f} MB)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-voice", action="store_true")
    ap.add_argument("--skip-render", action="store_true")
    ap.add_argument("--skip-audio", action="store_true")
    ap.add_argument("--quality", default=os.environ.get("RENDER_QUALITY", "full"), choices=["full", "fast"])
    ap.add_argument("--scale", default=None)
    ap.add_argument("--stills", default=None)
    ap.add_argument("--concurrency", default=os.environ.get("RENDER_CONCURRENCY", "2"))
    ap.add_argument("--frames", default=None, help="render only a slice, e.g. 0-90 (draft check)")
    ap.add_argument("--out", default=os.path.join(OUT, "short.mp4"))
    args = ap.parse_args()

    os.makedirs(OUT, exist_ok=True)
    node = shutil.which("node") or sys.exit("[build] node not found (install Node 20+)")
    py = sys.executable
    env = {"RENDER_QUALITY": args.quality}

    # 1. voice ---------------------------------------------------------------
    if not args.skip_voice:
        run([py, "scripts/gen_voice.py"])
    elif not has_voice():
        print("[build] --skip-voice but no voice.wav: the film will have no narration.")

    # 2. timing -> story IR ---------------------------------------------------
    run([node, "scripts/compile-plan.mjs"] + ([] if has_voice() else ["--estimate"]))

    # 3. score + mix ----------------------------------------------------------
    if not args.skip_audio:
        run([py, "scripts/make_audio.py"])

    if args.skip_render:
        return

    # 4. frames ---------------------------------------------------------------
    if args.stills:
        run([node, "scripts/render-stills.mjs", *args.stills.split(","), "--scale", args.scale or "0.5"])
        return

    raw = os.path.join(OUT, "video_raw.mp4")
    cmd = [node, "scripts/render-video.mjs", "--out", os.path.relpath(raw, ROOT), "--concurrency", str(args.concurrency)]
    if args.scale:
        cmd += ["--scale", args.scale]
    if args.frames:
        cmd += ["--frames", args.frames]
    run(cmd, env=env)

    # 5. mux ------------------------------------------------------------------
    mix = os.path.join(ROOT, "public", "audio", "mix.wav")
    if os.path.exists(mix):
        mux(raw, mix, args.out, float(args.scale or 1))
    else:
        print("[build] no mix.wav — leaving the video silent.")


if __name__ == "__main__":
    main()
