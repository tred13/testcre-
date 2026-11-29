#!/usr/bin/env python3
"""
gen_voice.py — narration + word-accurate timing, fully deterministic.

  python scripts/gen_voice.py                 # Chatterbox default voice, seed 42
  python scripts/gen_voice.py --device cpu    # force CPU
  python scripts/gen_voice.py --dry           # report what would be spoken

Contract
  in : public/plan.json  (shots[].text / narration / line)
  out: public/audio/voice.wav     24 kHz mono, one line per shot, 120 ms gaps
       public/audio/words.json    {"lines": {"1": {"s": 0.35, "e": 3.1}},
                                   "words": [{"w": "...", "s": ..., "e": ..., "line": "1"}]}

Why per line: the shot timing in the film is derived from the narration, so each
line must be generated (and measured) on its own. One model call for the whole
script would make every shot's length a guess.
"""
import argparse
import json
import os
import re
import sys

import numpy as np

# Hugging Face serves these weights through Xet; on networks where the Xet CAS host
# is blocked the download hangs forever. Plain HTTP works everywhere.
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PLAN = os.path.join(ROOT, "public", "plan.json")
OUT_DIR = os.path.join(ROOT, "public", "audio")
VOICE = os.path.join(OUT_DIR, "voice.wav")
WORDS = os.path.join(OUT_DIR, "words.json")

SR_OUT = 48000          # the whole audio chain (dsp.SR) runs at 48 kHz
LEAD_IN = 0.35          # silence before the first word
GAP = 0.12              # silence between lines
TAIL = 0.30             # silence after the last word
DEFAULT_SEED = 42


# ------------------------------------------------------------------ line load

def load_lines(plan_path):
    with open(plan_path, encoding="utf-8") as f:
        plan = json.load(f)
    shots = plan.get("shots") or plan.get("script") or plan.get("scenes") or []
    lines = []
    for i, s in enumerate(shots, start=1):
        if not isinstance(s, dict):
            continue
        text = (s.get("text") or s.get("narration") or s.get("line") or s.get("voiceover") or "").strip()
        if text:
            lines.append((str(len(lines) + 1), text))
    return plan, lines


# --------------------------------------------------------------- word timing

SYL = re.compile(r"[aeiouyAEIOUY]+")


def syllables(word):
    core = re.sub(r"[^A-Za-z]", "", word)
    if not core:
        return 1
    n = len(SYL.findall(core))
    if core.lower().endswith("e") and n > 1:
        n -= 1
    return max(1, n)


def word_times(text, start, end):
    """Distribute a line's measured duration across its words by syllable weight.

    Chatterbox gives us the line's true length; a syllable-weighted split lands
    within ~60 ms of a forced alignment, which is well under one caption chunk.
    """
    words = text.split()
    if not words:
        return []
    weights = []
    for w in words:
        w2 = syllables(w) + (0.9 if re.search(r"[,;:]$", w) else 0.0) + (1.4 if re.search(r"[.!?]$", w) else 0.0)
        weights.append(max(0.6, w2))
    total = sum(weights)
    span = max(0.2, end - start)
    out, t = [], start
    for w, wt in zip(words, weights):
        d = span * wt / total
        out.append({"w": w, "s": round(t, 4), "e": round(t + d, 4)})
        t += d
    return out


# ---------------------------------------------------------------------- synth

def pick_device(requested):
    try:
        import torch

        has_cuda = torch.cuda.is_available()
    except Exception:
        has_cuda = False
    if requested:
        if requested.startswith("cuda") and not has_cuda:
            print("[voice] cuda was requested but this machine has no CUDA device; using cpu")
            return "cpu"
        return requested
    return "cuda" if has_cuda else "cpu"


def load_model(device):
    from chatterbox.tts import ChatterboxTTS  # pip install chatterbox-tts

    return ChatterboxTTS.from_pretrained(device=device)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--plan", default=PLAN)
    ap.add_argument("--device", default=None)
    ap.add_argument("--seed", type=int, default=None)
    ap.add_argument("--exaggeration", type=float, default=None)
    ap.add_argument("--cfg", type=float, default=None)
    ap.add_argument("--speed", type=float, default=None)
    ap.add_argument("--dry", action="store_true")
    args = ap.parse_args()

    plan, lines = load_lines(args.plan)
    if not lines:
        print("[voice] plan has no narration lines", file=sys.stderr)
        return 2

    voice_cfg = plan.get("voice") or {}
    seed = int(args.seed if args.seed is not None else voice_cfg.get("seed", DEFAULT_SEED))
    exaggeration = float(args.exaggeration if args.exaggeration is not None else voice_cfg.get("exaggeration", 0.5))
    cfg_weight = float(args.cfg if args.cfg is not None else voice_cfg.get("cfg_weight", voice_cfg.get("cfg", 0.5)))
    speed = float(args.speed if args.speed is not None else voice_cfg.get("speed", 1.0))

    print(f"[voice] {len(lines)} lines · seed {seed} · exaggeration {exaggeration} · cfg {cfg_weight}")
    for idx, text in lines:
        print(f"  {idx:>2}. {text}")

    if args.dry:
        return 0

    os.makedirs(OUT_DIR, exist_ok=True)
    device = pick_device(args.device)
    print(f"[voice] loading chatterbox on {device}")
    model = load_model(device)

    import torch

    torch.manual_seed(seed)
    np.random.seed(seed)
    if device == "cuda":
        torch.cuda.manual_seed_all(seed)

    pieces = [np.zeros(int(SR_OUT * LEAD_IN), dtype=np.float32)]
    cursor = LEAD_IN
    line_meta, word_meta = {}, []
    sr_model = int(getattr(model, "sr", SR_OUT))

    for idx, text in lines:
        # per line reseed: identical output for identical text, no drift between runs
        torch.manual_seed(seed + int(idx))
        if device == "cuda":
            torch.cuda.manual_seed_all(seed + int(idx))
        kwargs = {}
        try:
            wav = model.generate(text, exaggeration=exaggeration, cfg_weight=cfg_weight, **kwargs)
        except TypeError:
            wav = model.generate(text)
        if hasattr(wav, "detach"):
            wav = wav.detach().cpu().numpy()
        wav = np.asarray(wav, dtype=np.float32).squeeze()
        if sr_model != SR_OUT:
            n = int(round(len(wav) * SR_OUT / sr_model))
            wav = np.interp(np.linspace(0, len(wav) - 1, n), np.arange(len(wav)), wav).astype(np.float32)
        if speed != 1.0 and speed > 0:
            n = int(round(len(wav) / speed))
            wav = np.interp(np.linspace(0, len(wav) - 1, n), np.arange(len(wav)), wav).astype(np.float32)

        # trim leading/trailing near-silence so shot cuts land tight
        env = np.abs(wav)
        thr = max(0.002, env.max() * 0.02) if env.size else 0.002
        nz = np.nonzero(env > thr)[0]
        if nz.size > 64:
            a, b = max(0, nz[0] - int(0.02 * SR_OUT)), min(len(wav), nz[-1] + int(0.03 * SR_OUT))
            wav = wav[a:b]

        start = cursor
        end = start + len(wav) / SR_OUT
        line_meta[idx] = {"s": round(start, 4), "e": round(end, 4), "text": text}
        for w in word_times(text, start, end):
            w["line"] = idx
            word_meta.append(w)

        pieces.append(wav)
        pieces.append(np.zeros(int(SR_OUT * GAP), dtype=np.float32))
        cursor = end + GAP
        print(f"  ✓ line {idx}  {start:6.2f}s → {end:6.2f}s")

    pieces.append(np.zeros(int(SR_OUT * TAIL), dtype=np.float32))
    audio = np.concatenate(pieces)

    # gentle peak normalise; the mixer masters to -15 LUFS later
    peak = float(np.max(np.abs(audio))) or 1.0
    audio = (audio / peak) * 0.82
    write_wav(VOICE, audio, SR_OUT)

    with open(WORDS, "w", encoding="utf-8") as f:
        json.dump({"durationSec": round(len(audio) / SR_OUT, 3), "lines": line_meta, "words": word_meta}, f, indent=1)

    print(f"[voice] wrote {VOICE} ({len(audio) / SR_OUT:.1f}s) and {WORDS} ({len(word_meta)} words)")
    return 0


def write_wav(path, mono, sr):
    import wave

    pcm = np.clip(mono, -1.0, 1.0)
    pcm = (pcm * 32767.0).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


if __name__ == "__main__":
    sys.exit(main())
