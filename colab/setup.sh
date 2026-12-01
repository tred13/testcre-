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
# the one that can open a hardware WebGL context (Remotion --chrome-mode). It is
# downloaded here, but not started yet: it needs the system libraries below first.
CFT=node_modules/.remotion/chrome-for-testing/linux64/chrome-linux64/chrome
# It is downloaded by the probe below (only that command takes --chrome-mode).

# headless=new links against GTK/ATK and the usual X/ALSA stack. Colab does not
# ship all of it, and a missing one makes the browser die at startup with
# "libatk-1.0.so.0: cannot open shared object file" — which reads like "no GPU"
# but means "Chrome never ran". Each package is installed on its own so that one
# unavailable name cannot abort the rest (that bug kept libatk1.0-0 uninstalled).
echo "== headless chrome system libraries =="
apt-get update -qq || true
CHROME_LIBS="libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0 libcups2 libdrm2
  libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libnss3
  libnspr4 libpango-1.0-0 libcairo2 libasound2 libxshmfence1 libx11-xcb1
  libxcb-dri3-0 libgtk-3-0 fonts-liberation"
apt_one() {   # plain name first, then the 24.04 rename (libatk1.0-0 -> libatk1.0-0t64)
  apt-get install -y -qq --no-install-recommends "$1" >/dev/null 2>&1 && return 0
  case "$1" in *t64) return 1 ;; esac
  apt-get install -y -qq --no-install-recommends "$1t64" >/dev/null 2>&1
}
APT_MISSING=""
for p in $CHROME_LIBS; do apt_one "$p" || APT_MISSING="$APT_MISSING $p"; done
[ -n "$APT_MISSING" ] && echo "  unavailable:$APT_MISSING" || echo "  all present"

# The NVIDIA GL/Vulkan runtime is what a hardware WebGL context needs on top of
# that (Chrome team, developer.chrome.com/blog/supercharge-web-ai-testing). Colab's
# apt sources usually do not carry libnvidia-gl-<driver>, so this is best effort and
# never blocks the rest of setup.
echo "== GPU WebGL support =="
if command -v nvidia-smi >/dev/null 2>&1; then
  DRV=$(nvidia-smi --query-gpu=driver_version --format=csv,noheader | cut -d. -f1)
  apt-get install -y -qq --no-install-recommends libegl1 libvulkan1 vulkan-tools \
    >/dev/null 2>&1 || true
  if apt-get install -y -qq --no-install-recommends "libnvidia-gl-${DRV}" >/dev/null 2>&1; then
    echo "  libnvidia-gl-${DRV} installed (EGL/Vulkan runtime present)"
  else
    echo "  libnvidia-gl-${DRV} is not in the apt sources: no vendor GL runtime,"
    echo "  so Chrome falls back to SwiftShader (CPU) for the picture"
  fi
  command -v vulkaninfo >/dev/null && vulkaninfo --summary 2>/dev/null \
    | grep -E "GPU id|deviceName|driverVersion" | head -4 || true
fi

# Now the probe can mean something: same command the build uses, and it also
# downloads chrome-for-testing the first time. Read its last line, not its exit code.
npx remotion gpu --gl=angle-egl --chrome-mode=chrome-for-testing 2>&1 | tail -6 || true
if [ -x "$CFT" ]; then
  N=$(ldd "$CFT" 2>/dev/null | grep -c "not found" || true)
  echo "  chrome-for-testing: $N missing shared libraries"
fi

echo "== python deps =="
# pip 25 audits imports and raises BlockedImportError when a module is imported
# after an install has started in the same process:
#   "Blocked import of 'importlib.metadata._adapters' after pip install started.
#    Hook authors must import required modules before installation starts."
# That aborted the voice install on Colab. pip's own remedy is to import what the
# install will touch first, so pipq does that and then runs pip in this process.
pipq() {
  python3 - "$@" <<'PY'
import sys
import importlib.metadata, importlib.metadata._adapters  # noqa: F401  (pip blocks these later)
from pip._internal.cli.main import main
raise SystemExit(main(sys.argv[1:]))
PY
}
pipq install -q --upgrade pip
pipq install -q numpy scipy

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
  if ! pipq install -q --no-deps chatterbox-tts; then
    echo "  chatterbox-tts install failed; the voice stage falls back to the"
    echo "  bundled public/audio/voice.wav and the picture still renders"
  fi
  pipq install -q "librosa==0.11.0" s3tokenizer "diffusers==0.29.0" \
    "resemble-perth>=1.0.0" "conformer==0.3.2" "safetensors==0.5.3" \
    "pykakasi==2.3.0" pyloudnorm omegaconf "transformers>=4.46,<6" || true
  # Last resort: the plain install, pins and all, only if the above left nothing.
  if ! python3 -c "from chatterbox.tts import ChatterboxTTS" 2>/dev/null; then
    pipq install -q chatterbox-tts || true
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
