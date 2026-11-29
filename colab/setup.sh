#!/usr/bin/env bash
# Colab / fresh-Linux setup for testcr.  Idempotent: safe to re-run.
#   bash colab/setup.sh              # node + npm deps + python deps
#   bash colab/setup.sh --no-tts     # skip Chatterbox (a few GB of torch)
set -euo pipefail
cd "$(dirname "$0")/.."

WITH_TTS=1
for a in "$@"; do [ "$a" = "--no-tts" ] && WITH_TTS=0; done

echo "== system =="
command -v ffmpeg >/dev/null || (apt-get update -qq && apt-get install -y -qq ffmpeg >/dev/null)

if ! command -v node >/dev/null || [ "$(node -v | tr -dc '0-9' | cut -c1)" -lt 2 ]; then
  echo "== node 20 =="
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
echo "node $(node -v) / npm $(npm -v)"

echo "== node deps =="
npm install --no-audit --no-fund --loglevel=error

echo "== chrome headless shell (Remotion) =="
npx remotion browser ensure 2>/dev/null || echo "  (will download on first render)"

echo "== python deps =="
python3 -m pip install -q --upgrade pip
python3 -m pip install -q numpy scipy

if [ "$WITH_TTS" = "1" ]; then
  echo "== chatterbox tts (torch ~2.5 GB on first run) =="
  python3 -m pip install -q chatterbox-tts
  # chatterbox-tts pulls a torchvision built for a newer torch than the Colab image
  # ships, and transformers then dies on import ("torchvision::nms does not exist",
  # or a half-overwritten install: "_HAS_OPS"). Reinstalling the matching wheel is
  # not reliable, so: try it once, and if torchvision still will not work, remove it
  # — transformers runs without vision, a broken torchvision breaks the voice stage.
  echo "== torchvision / torch compatibility =="
  python3 - <<'PY'
import subprocess, sys

def probe():
    try:
        import torch, torchvision, torchvision.ops
        b = torch.ones(4, 4); s = torch.ones(4)
        torchvision.ops.nms(torch.stack([b, b]), s, 0.5)
        return torchvision.__version__
    except Exception as e:
        print(f"  torchvision unusable: {e}")
        return None

try:
    import torch
except Exception as e:
    print(f"  torch missing: {e}"); sys.exit(0)

ver = torch.__version__.split("+")[0]
want = "0.%d.0" % (int(ver.split(".")[1]) + 15)
cuda = torch.__version__.split("+")[1] if "+" in torch.__version__ else "cpu"

ok = probe()
if ok and ok.split("+")[0] != want:
    print(f"  torchvision {ok} does not belong to torch {ver} -> reinstalling {want}")
    ok = None
if not ok:
    print(f"  installing torchvision {want} for torch {torch.__version__}")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--force-reinstall", "--no-deps",
                    f"torchvision=={want}", "--index-url", f"https://download.pytorch.org/whl/{cuda}"],
                   check=False)
    ok = probe()
if not ok:
    print("  removing torchvision: a broken one kills the voice step, none is fine")
    subprocess.run([sys.executable, "-m", "pip", "uninstall", "-y", "-q", "torchvision"], check=False)
    try:
        import torchvision
        print("  torchvision still present after uninstall")
    except Exception:
        print("  torchvision removed")
else:
    print(f"  torchvision {ok} ok")
PY

  echo "== voice stage check =="
  python3 - <<'PY'
try:
    from chatterbox.tts import ChatterboxTTS  # noqa: F401
    print("  chatterbox.tts imports: the voice stage will run")
except Exception as e:
    print(f"  chatterbox.tts failed: {e}")
    print("  the build will use the bundled public/audio/voice.wav instead")
PY
fi

echo "== done =="
python3 scripts/selfcheck.py
