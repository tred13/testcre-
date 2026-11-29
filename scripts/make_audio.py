"""Mix narration + procedural score + frame-locked SFX, duck under voice, and master to -15.0 LUFS."""
import json
import os
import subprocess
import sys
import numpy as np
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsp import (  # noqa: E402
    SR,
    convolve_st,
    dbg,
    fades,
    integrated,
    limiter,
    lra,
    make_ir,
    ns,
    pan,
    place,
    read_wav,
    rng,
    st,
    true_peak,
    widen,
    write_wav,
)
from instruments import brush, glock, m2f, musicbox, pad, pluck, timpani, triangle, vibes  # noqa: E402
from sfx_gen import whoosh  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
VOICE_WAV = os.path.join(ROOT, "public", "audio", "voice.wav")
WORDS_JSON = os.path.join(ROOT, "public", "audio", "words.json")
MIX_WAV = os.path.join(ROOT, "public", "audio", "mix.wav")

TARGET_LUFS = -15.0
CEIL_DBTP = -1.2


def ensure_stereo(x, r, ms=12.0, amount=0.7):
    arr = np.asarray(x, dtype=float)
    if arr.ndim == 2:
        return arr if arr.shape[0] == 2 else np.stack([arr[0], arr[0]])
    return widen(arr, r, ms, amount)


STORY_JSON = os.path.join(ROOT, "public", "story.json")


def load_story():
    try:
        with open(STORY_JSON, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


MOODS = {
    # (progression as semitone triads, pluck gain, pad gain, percussion, colour)
    "curious": ([(0, 4, 7), (5, 9, 12), (9, 12, 16), (7, 11, 14)], 0.22, 0.15, "brush", "marimba"),
    "tense": ([(0, 3, 7), (0, 3, 8), (-2, 3, 7), (5, 8, 12)], 0.18, 0.19, "timpani", "vibes"),
    "triumph": ([(0, 4, 7), (7, 11, 14), (9, 12, 16), (5, 9, 12)], 0.26, 0.18, "snare", "brass"),
    "sad": ([(0, 3, 7), (-3, 0, 5), (-5, -1, 3), (-3, 0, 7)], 0.16, 0.2, "none", "musicbox"),
    "epic": ([(0, 7, 12), (-2, 5, 10), (3, 10, 15), (0, 7, 12)], 0.2, 0.22, "timpani", "pad"),
    "mystery": ([(0, 3, 7), (7, 10, 14), (-5, -1, 3), (2, 5, 9)], 0.15, 0.2, "none", "vibes"),
}

NOTE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def build_music(n_samples: int, r: np.random.Generator, story=None) -> np.ndarray:
    """Story-driven underscore: mood decides harmony + colour, shot heat decides weight."""
    buf = np.zeros((2, n_samples))
    mood = "curious"
    bpm = 112.0
    root = 0
    if story:
        mood = str(story.get("music", {}).get("mood", "curious")).lower()
        bpm = float(story.get("music", {}).get("bpm", 112) or 112)
        key = str(story.get("music", {}).get("key", "C")).strip("+- ").upper()[:1]
        root = NOTE.get(key, 0)
    prog, pluck_g, pad_g, perc, colour = MOODS.get(mood, MOODS["curious"])

    beat = 60.0 / bpm
    bar = 4 * beat
    base = 48 + root  # C3 transposed to the key
    n_bars = int(np.ceil((n_samples / SR) / bar))

    for b_idx in range(n_bars):
        t0 = b_idx * bar
        if t0 >= n_samples / SR:
            break
        chord = [base + iv for iv in prog[b_idx % len(prog)]]
        p = pad([m2f(m + 12) for m in chord], bar * 0.98, 0.34, r, att=0.22, rel=0.34)
        place(buf, p, t0, gain=pad_g)

        # marimba/pluck arpeggio, with the last bar of each 4-bar phrase opening up
        for sub in range(8):
            ts = t0 + sub * (beat * 0.5)
            if ts >= n_samples / SR:
                break
            note = chord[sub % len(chord)] + (12 if sub % 4 == 2 else 0)
            inst = pluck if colour != "musicbox" else musicbox
            pl = inst(m2f(note), 0.5, r, dur=0.4, bright=0.45) if colour != "musicbox" else musicbox(m2f(note), 0.45, r, dur=1.2)
            place(buf, pan(pl, -0.22 if sub % 2 == 0 else 0.22), ts, gain=pluck_g)

        if perc in ("brush", "snare"):
            for sub in range(4):
                place(buf, pan(brush(0.2, r, dur=0.12), 0.28), t0 + sub * beat + beat * 0.5, gain=0.08)
        if perc == "timpani" and b_idx % 2 == 0:
            place(buf, timpani(m2f(chord[0] + 12), 0.7, r, dur=1.4), t0, gain=0.13)

    ir = make_ir(0.7, 19, hf=1.4)
    out = buf * 0.85 + 0.15 * convolve_st(buf, ir)
    # intensity: duck the whole bed a touch during high-heat (action) shots, like a real mix does
    if story:
        for sh in story.get("shots", []):
            if float(sh.get("heat", 0)) > 0.8:
                a, b = ns(sh["a"] / 30.0), min(n_samples, ns(sh["b"] / 30.0))
                out[:, a:b] *= 0.82
    return out


def build_sfx(n_samples: int, r: np.random.Generator, story=None) -> np.ndarray:
    """Cut-locked SFX: an air whoosh on every hard cut, a body hit on the big ones."""
    buf = np.zeros((2, n_samples))
    if not story:
        return buf
    fps = float(story.get("fps", 30))
    shots = story.get("shots", [])
    for i, sh in enumerate(shots):
        t_cut = sh["a"] / fps
        if i > 0 and t_cut < n_samples / SR:
            heat = float(sh.get("heat", 0.5))
            # whoosh lands 6 frames BEFORE the cut so the new shot snaps in on its tail
            place(buf, st(whoosh(0.42, r, peak=0.10, f_lo=280, f_hi=2600)), max(0.0, t_cut - 0.2), gain=0.16 + 0.16 * heat)
            if heat > 0.72:
                place(buf, timpani(m2f(36), 0.8, r, dur=1.2), t_cut, gain=0.16)
        cam = str(sh.get("camera", ""))
        if cam in ("whip", "tele") and t_cut < n_samples / SR:
            place(buf, st(whoosh(0.30, r, peak=0.08, f_lo=600, f_hi=5200, air=0.4)), t_cut + 0.05, gain=0.14)
        if any(isinstance(c, dict) and c.get("act") in ("cheer", "raise") for c in sh.get("cast", [])):
            place(buf, pan(glock(m2f(84), 0.6, r, dur=0.9), 0.1), t_cut + 0.25, gain=0.14)
    return buf


def build_duck_curve(n_samples: int, words: list[dict]) -> np.ndarray:
    dk = np.zeros(n_samples)
    for w in words:
        a = max(0, ns(float(w["s"]) - 0.04))
        b = min(n_samples, ns(float(w["e"]) + 0.06))
        dk[a:b] = -5.2
    return ndimage.uniform_filter1d(dk, ns(0.09), mode="nearest")


def main():
    with open(WORDS_JSON, encoding="utf-8") as f:
        meta = json.load(f)
    words = meta.get("words", [])

    if os.path.exists(VOICE_WAV):
        v_raw, sr = read_wav(VOICE_WAV)
        assert sr == SR, f"Expected {SR}Hz voice.wav, got {sr} — regenerate with scripts/gen_voice.py"
        v = st(v_raw)
    else:
        dur_fallback = float(meta.get("durationSec", 5.0))
        v = np.zeros((2, ns(dur_fallback)))

    # the film's length comes from the story (shot timing), never from the voice file:
    # a short line must not cut the last shot's music off.
    story = load_story()
    film_sec = float(story.get("totalFrames", 0)) / float(story.get("fps", 30)) if story else 0.0
    if film_sec > v.shape[1] / SR + 0.2:
        pad = np.zeros((2, ns(film_sec) - v.shape[1]))
        v = np.concatenate([v, pad], axis=1)
    n_samples = v.shape[1]
    dur_total = n_samples / SR

    r = rng(2026)
    m_raw = build_music(n_samples, r, story)
    s_raw = build_sfx(n_samples, r, story)

    has_voice = np.max(np.abs(v)) > 1e-4
    v_lufs = integrated(v) if has_voice else -16.0
    m_lufs = integrated(m_raw)
    s_lufs = integrated(s_raw)
    m_gain = dbg((v_lufs - 11.5) - m_lufs) if np.isfinite(m_lufs) else 0.0
    s_gain = dbg((v_lufs - 9.0) - s_lufs) if np.isfinite(s_lufs) else 0.0

    dk = build_duck_curve(n_samples, words) if has_voice else np.zeros(n_samples)
    m = m_raw * m_gain * dbg(dk)[None, :]
    s = s_raw * s_gain * dbg(dk * 0.45)[None, :]

    mix0 = v + m + s
    end_idx = ns(max(0.0, dur_total - 0.04))
    mix0[:, end_idx:] *= np.linspace(1.0, 0.0, n_samples - end_idx)[None, :]

    gain_db = TARGET_LUFS - integrated(mix0)
    for _ in range(5):
        y, _ = limiter(mix0 * dbg(gain_db), ceil_db=CEIL_DBTP)
        cur_i = integrated(y)
        if abs(cur_i - TARGET_LUFS) < 0.03:
            break
        gain_db += TARGET_LUFS - cur_i

    y = fades(y, 0.002, 0.035)
    write_wav(MIX_WAV, y, bits=24)
    print(f"mix.wav written: {n_samples} samples ({dur_total:.3f}s), I={integrated(y):.2f} LUFS, TP={true_peak(y):.2f} dBTP, LRA={lra(y):.1f} LU")

    eb = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", MIX_WAV, "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
        timeout=120,
    )
    idx = eb.stderr.rfind("Summary:")
    print(eb.stderr[idx:] if idx >= 0 else eb.stderr[-800:])


if __name__ == "__main__":
    main()
