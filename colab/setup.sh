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
fi

echo "== done =="
python3 scripts/selfcheck.py
