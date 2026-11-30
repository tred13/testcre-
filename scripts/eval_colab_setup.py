#!/usr/bin/env python3
"""eval_colab_setup.py — the Colab decision path, measured on this machine.

No GPU is needed: everything the T4 run depends on except the driver itself is
decidable here. Each case runs the shipped code and records what it answered, so
a change to the renderer pick or the voice install is checked against results
instead of a claim.

  python scripts/eval_colab_setup.py                  # out/colab_setup_metrics.json
  python scripts/eval_colab_setup.py --out /tmp/m.json
"""
import argparse
import datetime
import json
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STUB = """#!/usr/bin/env node
const mode = process.env.FAKE_STATUS;
if (mode === 'hw') console.log('WebGL: Hardware accelerated');
else if (mode === 'sw') console.log('WebGL: Software only, hardware acceleration unavailable');
else process.exit(1);
"""


def write_stub(folder):
    path = os.path.join(folder, "remotion")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(STUB)
    os.chmod(path, 0o755)
    return path


def eval_probe():
    """Only a hardware status may count as a GPU; software and crashes must not."""
    sys.path.insert(0, os.path.join(ROOT, "scripts"))
    import build  # noqa: PLC0415 - the module under test

    tmp = tempfile.mkdtemp()
    try:
        stub = write_stub(tmp)
        got = []
        for mode in ("hw", "sw", "crash"):
            os.environ["FAKE_STATUS"] = mode
            got.append(build.probe_renderer("node", "angle-egl", stub)[0])
        want = [True, False, False]
        return got == want, {"stub_statuses": ["hardware", "software", "crash"],
                             "accepted": got, "expected": want}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def eval_gl_mapping():
    """A GPU gl path must switch to Chrome for Testing; software must not."""
    script = (
        "import('./scripts/gl-options.mjs').then(({glSettings}) => {"
        "const pick = (e) => glSettings(e);"
        "console.log(JSON.stringify([pick({}), pick({RENDER_GL:'angle-egl'}),"
        "pick({RENDER_GL:'vulkan'}), pick({RENDER_GL:'swangle'})]));});"
    )
    out = subprocess.run(["node", "-e", script], cwd=ROOT, capture_output=True,
                         text=True, check=True).stdout.strip()
    got = json.loads(out)
    want = [
        {"gl": "swangle", "chromeMode": "headless-shell", "flags": {}},
        {"gl": "angle-egl", "chromeMode": "chrome-for-testing",
         "flags": {"enable-gpu": True, "ignore-gpu-blocklist": True}},
        {"gl": "vulkan", "chromeMode": "chrome-for-testing",
         "flags": {"enable-gpu": True, "ignore-gpu-blocklist": True}},
        {"gl": "swangle", "chromeMode": "headless-shell", "flags": {}},
    ]
    return got == want, {"settings": got}


def git(cwd, *args):
    return subprocess.run(
        ["git", "-c", "user.name=eval", "-c", "user.email=eval@localhost", *args],
        cwd=cwd, capture_output=True, text=True, check=True).stdout.strip()


def eval_notebook_sync():
    """Run cell 1's own lines against a stale clone: head must follow origin."""
    nb = json.load(open(os.path.join(ROOT, "colab", "testcr_render.ipynb"),
                        encoding="utf-8"))
    cell = next("".join(c["source"]) for c in nb["cells"]
                if "get the code" in "".join(c["source"]))
    code = "\n".join(l for l in cell.splitlines()
                     if not l.lstrip().startswith(("%", "!")))

    tmp = tempfile.mkdtemp()
    here = os.getcwd()
    try:
        origin = os.path.join(tmp, "origin.git")
        git(tmp, "init", "-q", "--bare", origin)
        seed = os.path.join(tmp, "seed")
        git(tmp, "init", "-q", seed)
        os.makedirs(os.path.join(seed, "public"), exist_ok=True)
        open(os.path.join(seed, "public", "plan.json"), "w").write('{"v":1}')
        open(os.path.join(seed, "file"), "w").write("one\n")
        git(seed, "add", "-A")
        git(seed, "commit", "-qm", "c1")
        git(seed, "branch", "-M", "main")
        git(seed, "push", "-q", origin, "main")
        git(origin, "symbolic-ref", "HEAD", "refs/heads/main")

        dest = os.path.join(tmp, "testcr")
        git(tmp, "clone", "-q", origin, dest)
        open(os.path.join(dest, "public", "plan.json"), "w").write('{"v":2}')
        open(os.path.join(seed, "file"), "w").write("one\ntwo\n")
        git(seed, "commit", "-qam", "c2")
        git(seed, "push", "-q", origin, "main")

        run = code.replace("'https://github.com/tred13/testcre-.git'", repr(origin))
        run = run.replace("'/content/testcr'", repr(dest))
        os.chdir(tmp)
        exec(compile(run, "cell1", "exec"), {"__name__": "__eval__"})  # noqa: S102
        head = git(dest, "rev-parse", "HEAD")
        want = git(seed, "rev-parse", "HEAD")
        plan = open(os.path.join(dest, "public", "plan.json")).read()
        ok = head == want and plan == '{"v":2}'
        return ok, {"head_matches_origin": head == want,
                    "kept_user_plan": plan == '{"v":2}'}
    finally:
        os.chdir(here)
        shutil.rmtree(tmp, ignore_errors=True)


def eval_install():
    """setup.sh must install chatterbox without its numpy pin and stay valid bash."""
    path = os.path.join(ROOT, "colab", "setup.sh")
    text = open(path, encoding="utf-8").read()
    syntax = subprocess.run(["bash", "-n", path]).returncode == 0
    flags = {"--no-deps chatterbox-tts": "--no-deps chatterbox-tts" in text,
             "plain install fallback": "pip install -q chatterbox-tts" in text,
             "fails loudly": "FAILED: chatterbox.tts" in text}
    return syntax and all(flags.values()), {"bash_syntax": syntax, **flags}


CASES = [("probe_renderer_classifies", eval_probe),
         ("gl_settings_mapping", eval_gl_mapping),
         ("notebook_cell1_syncs", eval_notebook_sync),
         ("setup_installs_chatterbox", eval_install)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "out", "colab_setup_metrics.json"))
    args = ap.parse_args()

    results, failures = {}, 0
    for name, fn in CASES:
        try:
            ok, detail = fn()
        except Exception as exc:  # noqa: BLE001 - a crashing case is a failed case
            ok, detail = False, {"error": f"{type(exc).__name__}: {exc}"}
        failures += 0 if ok else 1
        results[name] = {"passed": ok, **detail}
        print(f"[{'PASS' if ok else 'FAIL'}] {name}  {detail}", flush=True)

    metrics = {
        "measured_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "host_gpu": shutil.which("nvidia-smi") or "none on this machine",
        "cases": results,
        "summary": {"passed": len(CASES) - failures, "total": len(CASES)},
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(metrics, fh, indent=2)
    print(f"{metrics['summary']['passed']}/{metrics['summary']['total']} passed -> {args.out}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
