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
import tempfile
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


def probe_gl(node, gl):
    """True when Chrome can drive that WebGL renderer, judged on two frames."""
    probe_out = os.path.join(tempfile.gettempdir(), "_glprobe.mp4")
    e = dict(os.environ, RENDER_GL=gl, RENDER_QUALITY="fast")
    try:
        p = subprocess.run(
            [node, "scripts/render-video.mjs", "--out", probe_out, "--frames", "0-1",
             "--scale", "0.25", "--concurrency", "1"],
            cwd=ROOT, env=e, capture_output=True, text=True, timeout=600,
        )
        ok = p.returncode == 0 and os.path.exists(probe_out)
    except Exception:
        ok = False
    finally:
        try:
            os.remove(probe_out)
        except OSError:
            pass
    return ok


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

    # a GPU can be much faster here, but only when Chrome can actually reach it:
    # on a headless Colab T4 the WebGL context falls back to "Disabled" and the
    # whole render aborts. Probe one frame first (seconds) before the long run.
    cores = os.cpu_count() or 1
    gpu = gpu_name()
    if gpu and "RENDER_GL" not in os.environ:
        # egl is the one path that reaches a real GPU in headless Chrome on Linux
        # (Colab T4 included); angle is the older attempt. Both are probed on two
        # frames, because a refused context otherwise costs the whole render.
        chosen = ""
        for gl in ("vulkan", "egl", "angle"):
            print(f"[build] GPU: {gpu} — probing {gl} with two frames", flush=True)
            if probe_gl(node, gl):
                chosen = gl
                break
        if chosen:
            os.environ["RENDER_GL"] = chosen
            print(f"[build] {chosen} works: rendering on the GPU", flush=True)
        else:
            os.environ["RENDER_GL"] = "swangle"
            print(f"[build] Chrome cannot open a GPU WebGL context with {gpu} here;\n"
                  "[build] the picture runs on the CPU with the software rasteriser (the voice stage\n"
                  "[build] still uses the GPU). Expect minutes per shot, not seconds.", flush=True)
    elif gpu:
        print(f"[build] GPU: {gpu} — RENDER_GL={os.environ['RENDER_GL']} from the environment", flush=True)
    else:
        print("[build] no GPU — software rasteriser (swangle); use --quality fast", flush=True)
        os.environ.setdefault("RENDER_GL", "swangle")

    # Remotion aborts above the core count; never hand it more threads than we have.
    want = max(1, int(args.concurrency))
    if want > cores:
        print(f"[build] concurrency {want} > {cores} cores: using {cores}", flush=True)
        want = cores
    # Software rasterising is already multi-threaded inside each tab; extra tabs
    # on a CPU-only box just thrash (load 7 on 4 cores) and make every frame slower.
    if os.environ.get("RENDER_GL") != "angle" and "--concurrency" not in sys.argv:
        want = min(want, 2)
    args.concurrency = str(want)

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
    if not run(cmd, env=env, allow_fail=True) and os.environ.get("RENDER_GL") in ("egl", "angle"):
        print(f"[build] {os.environ['RENDER_GL']} could not drive the GPU — retrying with the\n"
              "[build] software rasteriser (slower; expect minutes per shot, not seconds)", flush=True)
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
