import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import wordsData from "../public/audio/words.json";

/**
 * Captions — reference typography: heavy grotesque, pure white, thick black
 * keyline, hard offset shadow, sitting just under the lower third, maximum two
 * words on screen at a time, popping 6% on entry.
 */

type WordEntry = { w: string; s: number; e: number; line?: string | number };
type Chunk = { tokens: string[]; a: number; b: number };

const MAX_WORDS = 2;

const clean = (raw: string) => raw.replace(/^[^\p{L}\p{N}'"]+|[^\p{L}\p{N}'"]+$/gu, "");

const buildChunks = (words: WordEntry[], fps: number): Chunk[] => {
  const chunks: Chunk[] = [];
  let cur: WordEntry[] = [];

  const flush = () => {
    if (!cur.length) return;
    const a = Math.max(0, Math.round(cur[0].s * fps));
    const b = Math.max(a + 4, Math.round((cur[cur.length - 1].e + 0.12) * fps));
    chunks.push({ tokens: cur.map((w) => w.w), a, b });
    cur = [];
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const prev = cur[cur.length - 1];
    const sameLine = !w.line || !prev || prev.line === w.line;
    const gap = prev ? w.s - prev.e : 0;
    const longFirst = cur.reduce((n, x) => n + clean(x.w).length + 1, 0) > 9;
    if (!sameLine || gap > 0.34 || longFirst || cur.length >= MAX_WORDS) flush();
    cur.push(w);
    if (/[.,!?;:]$/.test(w.w)) flush();
  }
  flush();

  for (let i = 0; i < chunks.length - 1; i++) {
    if (chunks[i].b > chunks[i + 1].a) chunks[i].b = chunks[i + 1].a;
  }
  return chunks;
};

const useFont = () => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const face = new FontFace("CaptionSans", `url(${staticFile("fonts/ArchivoBlack-Regular.ttf")})`);
    face
      .load()
      .then((f) => {
        document.fonts.add(f);
        setReady(true);
      })
      .catch(() => setReady(true));
  }, []);
  return ready;
};

export const CaptionsOverlay: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  useFont();

  const chunks = useMemo(() => buildChunks((wordsData as { words?: WordEntry[] }).words ?? [], fps), [fps]);
  const active = chunks.find((c) => frame >= c.a && frame < c.b);
  if (!active) return null;

  const age = frame - active.a;
  const pop = interpolate(age, [0, 2, 5], [0.9, 1.05, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const fade = interpolate(frame, [active.b - 2, active.b], [1, 0.85], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const size = width * (active.tokens.join(" ").length > 10 ? 0.088 : 0.098);

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: width * 0.40,
        paddingLeft: width * 0.07,
        paddingRight: width * 0.07,
      }}
    >
      <div
        style={{
          fontFamily: "CaptionSans, 'Arial Black', Arial, sans-serif",
          fontSize: size,
          lineHeight: 1.06,
          textAlign: "center",
          letterSpacing: "0.005em",
          transform: `scale(${pop})`,
          opacity: fade,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: `0 ${width * 0.022}px`,
        }}
      >
        {active.tokens.map((tok, i) => (
          <span
            key={`${active.a}_${i}`}
            style={{
              color: "#ffffff",
              WebkitTextStroke: `${Math.round(width * 0.0115)}px #000`,
              paintOrder: "stroke fill",
              textShadow: `0 ${Math.round(width * 0.006)}px 0 #000, 0 ${Math.round(width * 0.014)}px ${Math.round(
                width * 0.03
              )}px rgba(0,0,0,0.6)`,
            }}
          >
            {tok}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
