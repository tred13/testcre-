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
  # chatterbox-tts pins torch==2.6.0 and never imports torchvision, but the Colab
  # image ships a torchvision built for a different torch. pip then prints a
  # "dependency resolver" ERROR about it and can leave a half-overwritten package
  # behind, which kills transformers on import. Remove torchvision first: nothing
  # complains, and the voice stage runs fine without it.
  python3 -m pip uninstall -y -q torchvision 2>/dev/null || true
  python3 -m pip install -q chatterbox-tts
  echo "  (pip's resolver ERROR lines above name packages Colab itself installed,"
  echo "   google-adk / python-fasthtml with starlette — they do not stop the install)"
  echo "== torchvision / torch compatibility =="
  python3 - <<'PY'
import subprocess, sys

try:
    import torch
except Exception as e:
    print(f"  torch missing: {e}"); sys.exit(0)
try:
    import torchvision
except ImportError:
    print("  no torchvision — not needed by the voice stage")
    sys.exit(0)
try:
    b = torch.ones(4, 4); s = torch.ones(4)
    torchvision.ops.nms(torch.stack([b, b]), s, 0.5)
    print(f"  torchvision {torchvision.__version__} ok")
except Exception as e:
    print(f"  torchvision unusable ({e}) — removing it")
    subprocess.run([sys.executable, "-m", "pip", "uninstall", "-y", "-q", "torchvision"], check=False)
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
