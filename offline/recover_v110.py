"""Recover only the original 1.1.0 artifacts after reviewing their original native jobs."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

from verify_zip import verify

REPO = "TTKK-TK/TTKK-TK.github.io"
TAG = "offline-v1.1.0"
SOURCE = "804714b7505fdcc7fcc229c919d300cbe9f28b7d"
TAG_OBJECT = "2671a1715724e4fcac168ee59869d4ae3a01c0ac"
RUN = 46733529634
SUMS_SHA = "36cb979ccfa6a0ef5e3b98d10914016ed33f91df4b228128bfa10413a450ba4f"
ROOT = Path(__file__).resolve().parent
PIN = {"tag": TAG, "tag_object": TAG_OBJECT, "commit": SOURCE, "run": RUN, "bundle_job": 142951080530,
       "windows_job": 142952079003, "linux_job": 142952079044, "artifact": "offline-packages"}
FILES = {f"TTKK-Portfolio-{platform}.zip" for platform in ("windows-x64","linux-x64","macos-arm64")}


def check(condition, detail):
    if not condition:
        raise ValueError(detail)


def api(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"], timeout=60))


def evidence(get=api):
    ref = get(f"git/ref/tags/{TAG}")
    check(ref["object"]["type"] == "tag" and ref["object"]["sha"] == TAG_OBJECT, "Tag object differs.")
    tag = get(f"git/tags/{TAG_OBJECT}")
    check(tag["tag"] == TAG and tag["object"]["type"] == "commit" and tag["object"]["sha"] == SOURCE, "Tag target differs.")
    run = get(f"actions/runs/{RUN}")
    check(run["id"] == RUN and run["head_sha"] == SOURCE and run["head_branch"] == TAG and run["run_attempt"] == 1
          and run["event"] == "push" and run["path"] == ".github/workflows/offline.yml"
          and run["status"] == "completed" and run["conclusion"] == "failure", "Wrong source run.")
    jobs = {j["id"]:j for j in get(f"actions/runs/{RUN}/attempts/1/jobs?per_page=100")["jobs"]}
    bundle = jobs[PIN["bundle_job"]]
    check(bundle["run_id"] == RUN and bundle["name"] == "bundle" and bundle["conclusion"] == "success", "Bundle job failed.")
    for job_id, platform, binary in [(PIN["windows_job"],"windows-x64","Portfolio.exe"),(PIN["linux_job"],"linux-x64","Portfolio")]:
        job = jobs[job_id]
        check(job["run_id"] == RUN and platform in job["name"] and job["status"] == "completed"
              and job["conclusion"] == ("failure" if platform=="windows-x64" else "success"), "Wrong native job.")
        steps = {s["number"]: s for s in job["steps"]}
        def step(number, expected, result):
            s = steps[number]
            check(expected in s["name"] and s["conclusion"] == result, f"{platform}: original step {number} differs.")
        step(6, f"offline/verify_zip.py release/TTKK-Portfolio-{platform}.zip --extract bundle", "success")
        smoke = f"offline/smoke.mjs bundle/{binary} bundle/site"
        step(10, smoke, "success")
        if platform=="linux-x64":
            step(11, smoke, "success")
        else:
            step(12, smoke, "failure")
    artifacts = [a for a in get(f"actions/runs/{RUN}/artifacts?per_page=100")["artifacts"] if a["name"] == PIN["artifact"]]
    check(len(artifacts) == 1 and not artifacts[0]["expired"], "Original artifact missing, duplicated or expired.")
    print(f"Verified tag, run {RUN}, three named jobs and original artifact {artifacts[0]['id']}.")


def archives(folder):
    check({p.name for p in folder.iterdir()} == FILES | {"SHA256SUMS"}, "Unexpected outer file set.")
    sums = (folder/"SHA256SUMS").read_bytes()
    check(hashlib.sha256(sums).hexdigest() == SUMS_SHA, "Original checksum file does not match its pinned digest.")
    expected = {name:digest for digest,name in [line.split("  ",1) for line in sums.decode("ascii").splitlines()]}
    check(set(expected) == FILES, "Unexpected checksum entries.")
    for name, digest in sorted(expected.items()):
        with (folder/name).open("rb") as stream:
            check(hashlib.file_digest(stream,"sha256").hexdigest() == digest, f"Outer digest differs: {name}")
        print(f"{digest}  {name}  ({verify(folder/name)} verified members)")


def notes(path):
    original = subprocess.check_output(["git","show",f"{SOURCE}:offline/RELEASE.md"]).decode("utf-8")
    text = original.replace("浏览器验证七个工具", "原始任务中的 Chromium 工作流通过")
    text += (f"\n\n### 原始平台检查\n\n[原始运行](https://github.com/{REPO}/actions/runs/{RUN})中，"
             "Windows 和 Linux 的解包及 Chromium 检查均通过，Linux Firefox 通过。"
             "托管 Windows WebKit 的 ToneWeft A/B 原生音频播放检查在等待媒体元数据时超时；该项失败。"
             "本次发布下载的是原始构建产物，逐项核对内外 SHA-256 后发布。\n")
    path.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["evidence","archives"])
    parser.add_argument("--assets", type=Path, default=Path("release"))
    parser.add_argument("--notes", type=Path)
    args = parser.parse_args()
    check(json.loads((ROOT/"recovery-v1.1.0.json").read_text(encoding="utf-8")) == PIN, "Recovery manifest was changed.")
    if args.mode == "evidence":
        evidence()
    else:
        archives(args.assets)
        if args.notes:
            notes(args.notes)
