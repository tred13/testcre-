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
import json
import os
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "out")


def run(cmd, env=None, allow_fail=False):
    print(f"\n$ {' '.join(cmd)}", flush=True)
    e = dict(os.environ)
    if env:
        e.update(env)
    t0 = time.time()
    p = subprocess.run(cmd, cwd=ROOT, env=e)
    if p.returncode != 0:
        if allow_fail:
            print(f"  failed ({p.returncode}), continuing", flush=True)
            return False
        sys.exit(f"\n[build] step failed ({p.returncode}): {' '.join(cmd)}")
    print(f"  done in {time.time() - t0:.1f}s", flush=True)
    return True


def has_voice():
    return os.path.exists(os.path.join(ROOT, "public", "audio", "voice.wav"))


def gpu_name():
    """Name of the CUDA device, or "" when this machine has no usable GPU."""
    smi = shutil.which("nvidia-smi")
    if not smi:
        return ""
    try:
        p = subprocess.run([smi, "--query-gpu=name", "--format=csv,noheader"],
                           capture_output=True, text=True)
        return p.stdout.strip().splitlines()[0] if p.returncode == 0 and p.stdout.strip() else ""
    except Exception:
        return ""


def voice_matches_plan():
    """True when words.json was made from the narration in plan.json.

    The repo ships a rendered voice.wav for the example film; reusing it after the
    script was rewritten would put old narration under new captions.
    """
    try:
        with open(os.path.join(ROOT, "public", "audio", "words.json")) as f:
            words = json.load(f)
        with open(os.path.join(ROOT, "public", "plan.json")) as f:
            plan = json.load(f)
        lines = words["lines"]
        order = sorted(lines, key=lambda k: int(k))
        spoken = [" ".join(str(lines[k].get("text", "")).split()).lower() for k in order]
        shots = plan if isinstance(plan, list) else plan.get("shots", [])
        wanted = [" ".join(str(s.get("text", "")).split()).lower() for s in shots]
        return spoken == wanted
    except Exception:
        return False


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

    # a GPU is 20-50x faster here; use it without being asked, and say so
    gpu = gpu_name()
    if gpu:
        print(f"[build] GPU: {gpu} — hardware rasteriser (angle), full quality", flush=True)
        if "RENDER_GL" not in os.environ:
            os.environ["RENDER_GL"] = "angle"
        if args.concurrency == "2" and "RENDER_CONCURRENCY" not in os.environ:
            args.concurrency = "4"
    else:
        print("[build] no GPU — software rasteriser (swangle); use --quality fast", flush=True)
        os.environ.setdefault("RENDER_GL", "swangle")

    # 1. voice ---------------------------------------------------------------
    if not args.skip_voice:
        ok = run([py, "scripts/gen_voice.py"], allow_fail=True)
        if not ok:
            if has_voice() and voice_matches_plan():
                print("[build] TTS failed — the bundled voice.wav already narrates this exact\n"
                      "[build] script, so the render continues. Fix `bash colab/setup.sh` if you\n"
                      "[build] want new narration.", flush=True)
            elif has_voice():
                sys.exit("[build] TTS failed and the bundled voice.wav narrates a different\n"
                         "[build] script, so it cannot be used. Run `bash colab/setup.sh` to fix\n"
                         "[build] the install, or pass --skip-voice only if the timing is close.")
            else:
                sys.exit("[build] no voice.wav and TTS failed: run `bash colab/setup.sh`, "
                         "or add your own audio/voice.wav")
    elif not has_voice():
        print("[build] --skip-voice but no voice.wav: the film will have no narration.")
    elif not voice_matches_plan():
        print("[build] --skip-voice: voice.wav narrates a different script; captions and\n"
              "[build] narration will disagree.", flush=True)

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
    if not run(cmd, env=env, allow_fail=True) and os.environ.get("RENDER_GL") == "angle":
        print("[build] angle could not drive the GPU — retrying with the software rasteriser\n"
              "[build] (slower; expect minutes per shot, not seconds)", flush=True)
        os.environ["RENDER_GL"] = "swangle"
        run(cmd, env=env)

    # 5. mux ------------------------------------------------------------------
    mix = os.path.join(ROOT, "public", "audio", "mix.wav")
    if os.path.exists(mix):
        mux(raw, mix, args.out, float(args.scale or 1))
    else:
        print("[build] no mix.wav — leaving the video silent.")


if __name__ == "__main__":
    main()
