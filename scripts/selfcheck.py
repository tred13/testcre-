#!/usr/bin/env python3
"""
selfcheck.py — preflight for the whole template. Fails loudly BEFORE a long render.

  python scripts/selfcheck.py           # environment + plan + assets
  python scripts/selfcheck.py --plan X  # check another plan file

Exit 0 = everything needed for a render is present.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OK, WARN, BAD = "ok", "warn", "fail"
rows = []


def check(name, fn):
    try:
        state, detail = fn()
    except Exception as e:  # a broken check must never crash the preflight
        state, detail = BAD, f"{type(e).__name__}: {e}"
    rows.append((name, state, detail))
    return state


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--plan", default=os.path.join(ROOT, "public", "plan.json"))
    args = ap.parse_args()

    check("node", lambda: (OK, subprocess.run(["node", "-v"], capture_output=True, text=True).stdout.strip())
          if shutil.which("node") else (BAD, "node not installed (Node 20+)"))
    check("ffmpeg", lambda: (OK, shutil.which("ffmpeg") or "missing") if shutil.which("ffmpeg") else (BAD, "apt-get install ffmpeg"))
    check("node_modules", lambda: (OK, "present") if os.path.isdir(os.path.join(ROOT, "node_modules", "three"))
          else (BAD, "run: npm install"))

    def fonts():
        missing = [f for f in ("ArchivoBlack-Regular.ttf", "Anton-Regular.ttf")
                   if not os.path.exists(os.path.join(ROOT, "public", "fonts", f))]
        return (BAD, f"missing {missing}") if missing else (OK, "Archivo Black + Anton")

    check("fonts", fonts)

    def plan():
        with open(args.plan, encoding="utf-8") as f:
            p = json.load(f)
        if isinstance(p, list):
            shots = p  # README: a bare array of shots is a valid plan too
        elif isinstance(p, dict):
            shots = p.get("shots") or p.get("script") or p.get("scenes") or []
        else:
            shots = []
        spoken = [s for s in shots if isinstance(s, dict) and (s.get("text") or s.get("narration") or s.get("line"))]
        if not spoken:
            return BAD, "no shot has narration text"
        CAMS = {"low-push", "establish", "profile", "tele", "crane", "orbit", "topdown", "dutch", "closeup", "whip", "static"}
        SETS = {"rails", "canyon", "tunnel", "station", "office", "street", "boardroom", "aerial", "desert"}
        odd = [(i + 1, s.get("camera")) for i, s in enumerate(spoken) if s.get("camera") and s["camera"] not in CAMS]
        odd += [(i + 1, s.get("set")) for i, s in enumerate(spoken) if s.get("set") and s["set"] not in SETS]
        words = sum(len(str(s.get("text") or "").split()) for s in spoken)
        est = words / 3.4
        detail = f"{len(spoken)} spoken shots, ~{est:.0f}s of narration"
        if odd:
            return WARN, detail + f"; {len(odd)} values will be auto-mapped: {odd[:4]}"
        return OK, detail

    check("plan", plan)

    def compiler():
        r = subprocess.run(["node", "scripts/compile-plan.mjs", "--dry", "--estimate"],
                           cwd=ROOT, capture_output=True, text=True)
        if r.returncode != 0:
            return BAD, (r.stderr or r.stdout).strip().splitlines()[-1][:160]
        shots = [ln for ln in r.stdout.splitlines() if ln.strip().startswith(tuple("0123456789"))]
        fixes = [ln for ln in r.stdout.splitlines() if "auto-fix" in ln]
        return (OK, f"compiled {len(shots)} shots clean") if not fixes else (WARN, f"{len(shots)} shots, {fixes[0].strip()}")

    check("compiler", compiler)

    def python_deps():
        missing = []
        for m in ("numpy", "scipy"):
            try:
                __import__(m)
            except ImportError:
                missing.append(m)
        tts = "absent"
        try:
            # the top-level package imports fine even when its TTS entry point is
            # broken by a torchvision clash, so probe the module the voice stage uses
            from chatterbox.tts import ChatterboxTTS  # noqa: F401
            tts = "ready"
        except Exception:
            pass
        if missing:
            return BAD, f"missing python modules {missing}"
        return OK, f"numpy+scipy; chatterbox {tts}" + ("" if tts == "ready" else " (voice stage will refuse to run)")

    check("python", python_deps)

    def audio_assets():
        v = os.path.join(ROOT, "public", "audio", "voice.wav")
        w = os.path.join(ROOT, "public", "audio", "words.json")
        if not os.path.exists(w):
            return WARN, "no words.json yet (timing will be estimated)"
        if not os.path.exists(v):
            return WARN, "words.json but no voice.wav (silent film)"
        return OK, "voice.wav + words.json"

    check("voice", audio_assets)

    width = max(len(r[0]) for r in rows)
    icon = {OK: "OK  ", WARN: "WARN", BAD: "FAIL"}
    for name, state, detail in rows:
        print(f"[{icon[state]}] {name.ljust(width)}  {detail}")
    bad = [r for r in rows if r[1] == BAD]
    print()
    if bad:
        print(f"NOT READY — {len(bad)} blocking issue(s): {', '.join(r[0] for r in bad)}")
        return 1
    print("READY — python scripts/build.py (add --quality fast on a CPU-only machine)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
