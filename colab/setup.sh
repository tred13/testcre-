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
  # pip happily pairs a shiny torchvision with the torch Colab already has, and
  # transformers then dies with "operator torchvision::nms does not exist".
  # Put torchvision back on the release that matches the installed torch.
  echo "== torchvision / torch compatibility =="
  python3 - <<'PY'
import subprocess, sys
try:
    import torch
except Exception as e:
    print(f"  torch missing: {e}"); sys.exit(0)
want = "0.%d.0" % (int(torch.__version__.split("+")[0].split(".")[1]) + 15)
try:
    import torchvision
    have = torchvision.__version__.split("+")[0]
except Exception as e:
    have = None
    print(f"  torchvision unusable: {e}")
if have != want:
    print(f"  torch {torch.__version__} wants torchvision {want} (have {have}) -> reinstalling")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--force-reinstall",
                    "--no-deps", f"torchvision=={want}"], check=False)
    try:
        import torchvision
        print(f"  torchvision {torchvision.__version__} ok")
    except Exception as e:
        print(f"  still broken: {e} (the film will fall back to the bundled voice.wav)")
else:
    print(f"  torchvision {have} matches torch {torch.__version__}")
PY
fi

echo "== done =="
python3 scripts/selfcheck.py
