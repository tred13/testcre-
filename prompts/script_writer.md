# Script writer prompt — fill `public/plan.json`

You are writing a short vertical explainer film (30–70 s, 9:16). You output **one JSON
object** and nothing else. The renderer supplies cameras, lighting, colour, voice and music;
you supply the story, the places, the people and the shots.

## Output shape

```json
{
  "title": "Why X works",
  "characters": [
    { "id": "hero", "outfit": "railman", "expr": "neutral" },
    { "id": "boss", "outfit": "boss", "expr": "smug" }
  ],
  "music": { "mood": "curious", "bpm": 112, "key": "D" },
  "voice": { "engine": "chatterbox", "seed": 42 },
  "shots": [
    {
      "set": "rails",
      "camera": "low-push",
      "light": "day",
      "cast": [{ "id": "hero", "at": "center", "act": "walk" }],
      "text": "One sentence of narration, spoken by the narrator.",
      "caption": "optional shorter on-screen line",
      "heat": 0.8
    }
  ]
}
```

## Rules that matter

1. **`text` is the whole shot.** Its length sets the shot length at ~3.4 words/second.
   Aim for 10–20 words. Never leave it empty (the shot is dropped).
2. **One idea per shot.** 8–16 shots for a one-minute film.
3. **Shot 1 is the hook.** Start on the most visual place, with `heat` 0.85–1.0.
4. **Change `set` every 1–2 shots.** Repetition is the fastest way to look cheap.
5. **Vary `camera`** — never the same move twice in a row.
6. **Characters**: declare them once in `characters`, refer to them by `id`.
7. No numbers on screen, no stage directions, no emoji in `text`. The captions are
   generated from `text` word by word.

## `set` (place)

`rails` desert railway · `canyon` trestle bridge over a gorge · `tunnel` bore through rock ·
`station` covered platform with a train · `office` wood-panelled boss office ·
`street` western main street · `boardroom` long table + banner · `aerial` top-down canyon ·
`desert` dunes and mesa.

Any unknown word is mapped to the closest set automatically (`track`→`rails`, `bridge`→`canyon`).

## `camera`

`low-push` (house shot: knee height, wide, creeping in) · `establish` (wide reveal) ·
`profile` (side truck) · `tele` (long lens, compressed) · `crane` (rise to god view) ·
`orbit` (arc around subject) · `topdown` (overhead) · `dutch` (tilted low push) ·
`closeup` (face) · `whip` (fast lateral swipe) · `static` (locked off).

## `cast`

`at`: `center`, `left`, `right`, `far-left`, `far-right`, `behind`, `front`.
`act`: `stand`, `walk`, `run`, `point`, `hip`, `wave`, `shrug`, `think`, `read`, `raise`, `cheer`, `slump`.
`expr`: `neutral`, `stern`, `grin`, `laugh`, `whistle`, `nervous`, `shock`, `relief`, `dazed`, `pained`, `smile`, `smug`, `wink`, `furious`, `tired`.

## Outfits

`railman`, `boss`, `officer`, `worker`, `financier`, `newsboy`, `lady`, `hermit`, `engineer`,
`townsfolk`, `crowd`, `kid`, `soldier`, `mayor`.

## `light`

`day` (hard sun, blue sky) · `golden` (low warm sun) · `interior` (lamp-lit) · `night`.
Interior sets default to `interior` on their own.

## `music.mood`

`curious`, `tense`, `triumph`, `sad`, `epic`, `mystery`.

## Bad output the compiler fixes for you

Unknown set / camera / act / expression / outfit, missing `cast`, missing `light`,
a bare array of shots instead of an object, `script` or `scenes` instead of `shots`.
You still get better results by using the vocabulary above exactly.
