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

# Headless Chrome on Colab refuses a GPU WebGL context until the NVIDIA GL/Vulkan
# libraries are present (Chrome team, developer.chrome.com/blog/supercharge-web-ai-testing).
echo "== GPU WebGL support =="
if command -v nvidia-smi >/dev/null 2>&1; then
  DRV=$(nvidia-smi --query-gpu=driver_version --format=csv,noheader | cut -d. -f1)
  if apt-get install -y -qq "libnvidia-gl-${DRV}" vulkan-tools >/dev/null 2>&1; then
    echo "  libnvidia-gl-${DRV} + vulkan-tools installed"
  else
    echo "  could not install libnvidia-gl-${DRV}; the picture will render on the CPU"
  fi
fi

echo "== python deps =="
python3 -m pip install -q --upgrade pip
python3 -m pip install -q numpy scipy

if [ "$WITH_TTS" = "1" ]; then
  echo "== chatterbox tts (torch ~2.5 GB on first run) =="
  # chatterbox-tts pins torch==2.6.0 and never imports torchvision, but Colab ships
  # a torchvision built for a different torch; pip then reports a resolver conflict
  # and can leave it half-overwritten. Install the wheel that belongs to this torch
  # (2.6.0 -> 0.21.0) instead: fastai and timm want torchvision present, so removing
  # it just moves the complaint.
  echo "== torchvision / torch compatibility =="
  python3 - <<'PY'
import subprocess, sys

def good():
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

if good():
    print("  torchvision ok"); sys.exit(0)

ver = torch.__version__            # e.g. 2.6.0+cu124
want = "0.21.0" if ver.startswith("2.6.") else None
cuda = ver.split("+")[1] if "+" in ver else "cpu"
if want:
    print(f"  installing torchvision {want} for torch {ver} (the version that matches it)")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--no-deps",
                    f"torchvision=={want}", "--index-url",
                    f"https://download.pytorch.org/whl/{cuda}"], check=False)
if not good():
    print("  removing torchvision: a broken one kills the voice step, none is fine")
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
