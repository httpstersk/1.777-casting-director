"""Run from the repo root: python3 audit/context/trial.py NEW_PRIVATE_OUTPUT_DIR."""
import concurrent.futures
import hashlib
import io
import json
import os
from pathlib import Path
import random
import shutil
import subprocess
import sys
import tarfile
import tempfile
import uuid

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
PLAN = json.loads((HERE / "protocol.json").read_text())
DOMAIN = json.loads((HERE / "domain.json").read_text())
CLI = os.environ.get("EVAL_CODEX", "codex")
RNG = random.SystemRandom()


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def git(path, *args):
    return subprocess.check_output(["git", "-C", str(path), *args])


def snapshots(out):
    archive = git(REPO, "archive", PLAN["base"])
    runs = []
    code = None
    for condition in "ABC":
        for task in PLAN["tasks"]:
            for _ in range(PLAN["replicates"]):
                name = uuid.uuid4().hex[:12]
                path = out / name / "tree"
                path.mkdir(parents=True)
                with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
                    tar.extractall(path, filter="data")
                if condition != "A":
                    for md in path.rglob("*.md"):
                        md.unlink()
                    (path / "AGENTS.md").write_text(PLAN["minimalRoot"])
                    if condition == "B":
                        for skill, body in DOMAIN.items():
                            (path / ".skills" / skill / "SKILL.md").write_text(
                                f"---\nname: {skill}\ndescription: {body.split('. ')[0]}.\n---\n\n{body}\n"
                            )
                git(path, "init", "-q", "-b", "trial")
                git(path, "add", ".")
                git(path, "-c", "user.name=Trial", "-c", "user.email=trial@localhost",
                    "-c", "commit.gpgsign=false", "commit", "-qm", "snapshot")
                assert not git(path, "status", "--porcelain")
                entries = git(path, "ls-tree", "-r", "HEAD").splitlines()
                nontext = [line for line in entries if not line.endswith(b".md")]
                assert code is None or code == nontext
                code = nontext
                runs.append(dict(id=name, task=task, condition=condition,
                                 commit=git(path, "rev-parse", "HEAD").decode().strip()))
    RNG.shuffle(runs)
    dump(out / "assignment.json", runs)
    dump(out / "registration.json", {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                                     for p in (HERE / "protocol.json", HERE / "domain.json")})
    return runs


def model(path, stage, prompt, schema, model_name):
    dump(path / (stage + ".input.json"), prompt)
    dump(path / (stage + ".schema.json"), schema)
    with tempfile.TemporaryDirectory() as neutral:
        command = [CLI, "exec", "--ephemeral", "--ignore-user-config", "--ignore-rules",
                   "--skip-git-repo-check", "-s", "read-only", "-C", neutral,
                   "--disable", "shell_tool", "--disable", "unified_exec", "--disable", "plugins",
                   "-c", "project_doc_max_bytes=0", "-c", 'model_reasoning_effort="low"',
                   "-m", model_name, "--json", "--output-schema", str(path / (stage + ".schema.json")), "-"]
        run = subprocess.run(command, input=prompt, text=True, capture_output=True, timeout=220)
    (path / (stage + ".events.jsonl")).write_text(run.stdout)
    (path / (stage + ".stderr")).write_text(run.stderr)
    run.check_returncode()
    events = [json.loads(line) for line in run.stdout.splitlines()]
    items = [e["item"] for e in events if "item" in e]
    if any(item["type"] not in ("agent_message", "reasoning") for item in items):
        raise ValueError(f"{stage} used an unscheduled tool")
    return json.loads(next(i["text"] for i in reversed(items) if i["type"] == "agent_message"))


def obj(properties):
    return dict(type="object", properties=properties, required=list(properties), additionalProperties=False)


STRING = dict(type="string")
PICKS = obj(dict(selects=dict(type="array", items=obj(dict(frameNumber=dict(type="integer"), caption=STRING)))))


def worker(out, assignment):
    path = out / assignment["id"]
    tree = path / "tree"
    task = assignment["task"]
    tracked = git(tree, "ls-files").decode().splitlines()
    allowed = [f for f in tracked if f.endswith((".ts", ".tsx", ".md", ".json", ".yml", ".mjs"))]
    header = "Use only the supplied workspace input. Do not call tools.\n"
    if task == "selects":
        allowed = [f for f in allowed if f.startswith(".skills/")]
        index = "\n".join((tree / f).read_text().split("---", 2)[1] for f in allowed)
        header += "Runtime skill index:\n" + index
    else:
        header += "Project instructions:\n" + (tree / "AGENTS.md").read_text()
        # The installed framework guide is available equally in every snapshot.
        guide = "node_modules/next/dist/docs/01-app/02-guides/testing/index.md"
        allowed.append(guide)
        (tree / guide).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(REPO / guide, tree / guide)
    question = header + "\nTask:\n" + PLAN["tasks"][task]
    query = question + "\nWorkspace files:\n" + "\n".join(allowed) + "\nRequest the exact paths whose contents you need."
    requested = model(path, "discovery", query, obj(dict(files=dict(type="array", items=STRING))), PLAN["worker"])["files"]
    if any(f not in allowed for f in requested):
        raise ValueError("unavailable path requested")
    files = {f: (tree / f).read_text() for f in dict.fromkeys(requested)}
    dump(path / "reads.json", list(files))
    artifact = model(path, "answer", question + "\nFiles opened:\n" + json.dumps(files, ensure_ascii=False),
                     obj(dict(function=STRING)) if task == "coding" else PICKS, PLAN["worker"])
    dump(path / "answer.json", artifact)
    print(assignment["id"], "finished", flush=True)


def main():
    out = Path(sys.argv[1]).resolve()
    out.mkdir(exist_ok=True)
    if (out / "assignment.json").exists():
        runs = json.loads((out / "assignment.json").read_text())
    else:
        runs = snapshots(out)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futures = {pool.submit(worker, out, r): r for r in runs if not (out / r["id"] / "answer.json").exists()}
        for future in concurrent.futures.as_completed(futures):
            try:
                future.result()
            except Exception as error:
                print(futures[future]["id"], type(error).__name__, str(error)[:200], flush=True)


if __name__ == "__main__":
    main()
