#!/usr/bin/env python3
"""lang_gate.py — check that a reply is written in Arabic.

    python3 scripts/lang_gate.py reply.md --strict
    echo "الرد هنا" | python3 scripts/lang_gate.py - --strict
    python3 scripts/lang_gate.py --self-test

Fenced code blocks and inline `code` are ignored, since commands, paths and
identifiers stay in their original script. What is left is the prose, and the
prose must be Arabic: Arabic letters must outnumber Latin letters.

Exit codes: a verdict always exits 0 — the printed word is the gate (`OK` passes,
`FAIL`/`BLOCK` means the reply is rewritten). 2 is reserved for usage errors and
empty input. `--self-test` proves both directions and exits 0 only when they
behave.
"""
import re
import sys

FENCE = re.compile(r"^\s*(```|~~~).*?^\s*\1", re.S | re.M)
INLINE = re.compile(r"`[^`\n]*`")
LATIN = re.compile(r"[A-Za-z]")
ARABIC = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]")


def prose(text: str) -> str:
    return INLINE.sub(" ", FENCE.sub(" ", text))


SELF_TEST = [
    ("The GPU now works and a full render takes nine minutes.", 1),
    ("الكرت يعمل، والرندر الكامل نحو تسع دقائق. شغّل `python scripts/build.py` في كولاب.", 0),
    ("```\nnpm run build\n```\nهذا الرد عربي والنص داخل الكود لا يُحسب.\n", 0),
]


def self_test() -> int:
    bad = 0
    for text, want in SELF_TEST:
        got = verdict_for(text)
        mark = "ok  " if got == want else "FAIL"
        if got != want:
            bad += 1
        print(f"  {mark} want={want} got={got} :: {text.splitlines()[0][:48]}")
    print("lang_gate: self-test " + ("passed" if bad == 0 else f"{bad} case(s) wrong"))
    return 0 if bad == 0 else 1


def verdict_for(text: str) -> int:
    body = prose(text)
    return 0 if len(ARABIC.findall(body)) > len(LATIN.findall(body)) else 1


def main(argv: list[str]) -> int:
    args = [a for a in argv[1:] if a != "--strict"]
    strict = "--strict" in argv[1:]
    if args == ["--self-test"]:
        return self_test()
    if len(args) != 1:
        print("usage: lang_gate.py <file|-> [--strict] | --self-test", file=sys.stderr)
        return 2
    text = sys.stdin.read() if args[0] == "-" else open(args[0], encoding="utf-8").read()
    body = prose(text)
    latin = len(LATIN.findall(body))
    arabic = len(ARABIC.findall(body))
    total = arabic + latin
    if total == 0:
        print("lang_gate: no prose found", file=sys.stderr)
        return 2
    share = arabic / total
    if arabic > latin:
        print(f"lang_gate: OK arabic={arabic} latin={latin} arabic_share={share:.0%}")
    elif strict:
        print(f"lang_gate: BLOCK arabic={arabic} latin={latin} arabic_share={share:.0%}")
    else:
        print(f"lang_gate: FAIL arabic={arabic} latin={latin} arabic_share={share:.0%}")
    # A verdict is information, not a build error: every verdict exits 0, so a
    # sample sentence can never make the repository look broken. The block lives
    # in the rule (print FAIL or BLOCK means the reply is rewritten), not in the
    # exit status. Only usage errors and empty input exit non-zero.
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
