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

echo "== chrome for testing (GPU-capable headless) =="
# chrome-headless-shell (old headless) has no GPU process, so a T4 can only ever
# reach SwiftShader there. The full Chrome for Testing binary in headless=new is
# the one that can open a hardware WebGL context (Remotion --chrome-mode).
npx remotion gpu --gl=angle-egl --chrome-mode=chrome-for-testing 2>&1 | tail -5 || true

# Headless Chrome on Colab refuses a GPU WebGL context until the NVIDIA GL/Vulkan
# libraries are present (Chrome team, developer.chrome.com/blog/supercharge-web-ai-testing).
echo "== GPU WebGL support =="
if command -v nvidia-smi >/dev/null 2>&1; then
  DRV=$(nvidia-smi --query-gpu=driver_version --format=csv,noheader | cut -d. -f1)
  # libgbm1/libnss3/libxkbcommon0 etc. are what headless=new needs to start at all.
  if apt-get install -y -qq "libnvidia-gl-${DRV}" libegl1 libvulkan1 vulkan-tools \
       libgbm1 libnss3 libxkbcommon0 libatk-bridge2.0-0 libcups2 libdrm2 \
       libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libpango-1.0-0 libcairo2 \
       libasound2 >/dev/null 2>&1; then
    echo "  libnvidia-gl-${DRV} + EGL/Vulkan runtime installed"
    command -v vulkaninfo >/dev/null && vulkaninfo --summary 2>/dev/null \
      | grep -E "GPU id|deviceName|driverVersion" | head -4 || true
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

  echo "== chatterbox tts =="
  # Installed without its pins: chatterbox-tts wants numpy<2 and torch==2.6.0.
  # On Colab (Python 3.12, numpy 2, torch 2.x) pip either downgrades numpy —
  # which breaks opencv/thinc — or builds an old numpy from source and fails
  # (resemble-ai/chatterbox#405). Colab's numpy and torch stay; only the
  # packages chatterbox imports are added.
  python3 -m pip install -q --no-deps chatterbox-tts
  python3 -m pip install -q "librosa==0.11.0" s3tokenizer "diffusers==0.29.0" \
    "resemble-perth>=1.0.0" "conformer==0.3.2" "safetensors==0.5.3" \
    "pykakasi==2.3.0" pyloudnorm omegaconf "transformers>=4.46,<6" || true
  # Last resort: the plain install, pins and all, only if the above left nothing.
  if ! python3 -c "from chatterbox.tts import ChatterboxTTS" 2>/dev/null; then
    python3 -m pip install -q chatterbox-tts || true
  fi

  echo "== voice stage check =="
  python3 - <<'PY'
try:
    from chatterbox.tts import ChatterboxTTS  # noqa: F401
    print("  chatterbox.tts imports: the voice stage will run")
except Exception as e:
    print(f"  FAILED: chatterbox.tts does not import ({e})")
    print("  the build falls back to the bundled public/audio/voice.wav; the picture still renders")
PY
fi

echo "== done =="
python3 scripts/selfcheck.py
