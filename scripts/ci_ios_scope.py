"""Conservative qualification scope for the hosted iOS Simulator job.

Only routine beta pushes consisting entirely of known shared simulation,
test, and documentation changes defer this platform build. Any uncertainty,
native/UI/build/package change, PR, main push or explicit dispatch runs it.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import re
import subprocess

SHA = re.compile(r"[0-9a-f]{40}")
ZERO = "0" * 40
SIMULATION_PREFIXES = (
    "redalert2/src/game/",
    "redalert2/src/test/game/",
    "redalert2/src/test/compatibility/",
    "redalert2/src/test/helpers/",
)


def known_shared_path(path: str) -> bool:
    # An allowlist deliberately errs toward a native check. In particular
    # shell, import, platform, package, version, locale, VFS and UI paths
    # are not deferred just because they use the shared web frontend.
    if any(path.startswith(prefix) for prefix in SIMULATION_PREFIXES):
        return path.endswith((".ts", ".tsx", ".json", ".md"))
    if path.startswith("docs/") and path.endswith(".md"):
        return True
    if path.startswith("redalert2/scripts/qualify-") and path.endswith(".ts"):
        return True
    return path == "scripts/check-integrated-engine.sh"


def requires_ios(event_name: str, ref: str, paths: list[str] | None) -> bool:
    # main and PR runs are the release-facing platform safety net.
    return (
        event_name != "push"
        or ref != "refs/heads/beta"
        or not paths
        or not all(known_shared_path(path) for path in paths)
    )


def git_paths(before: str, after: str, repo: Path) -> list[str] | None:
    """Diff the entire pushed range, not a possibly truncated head-commit list."""
    if (
        not SHA.fullmatch(before)
        or not SHA.fullmatch(after)
        or before == ZERO
        or after == ZERO
    ):
        return None
    try:
        # An ancestry mismatch (new branch, force push or incomplete history)
        # is an unknown change set, so the native build is required.
        subprocess.run(
            ["git", "merge-base", "--is-ancestor", before, after],
            cwd=repo, check=True, stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, timeout=30,
        )
        output = subprocess.check_output(
            ["git", "diff", "--name-only", "--no-renames", "-z", before, after],
            cwd=repo, stderr=subprocess.DEVNULL, timeout=60,
        )
        return [os.fsdecode(path) for path in output.split(b"\0") if path]
    except (OSError, subprocess.SubprocessError, UnicodeError):
        return None


def manual_matches(event: dict, ref: str, actual_sha: str) -> bool:
    value = event.get("inputs", {}).get("expected_sha", "")
    return (
        ref in {"refs/heads/beta", "refs/heads/main"}
        and isinstance(value, str)
        and bool(SHA.fullmatch(value))
        and value == actual_sha
    )


def evaluate(event_name: str, ref: str, actual_sha: str, event: dict, repo: Path) -> tuple[bool, str]:
    if event_name == "workflow_dispatch":
        if not manual_matches(event, ref, actual_sha):
            raise ValueError("Manual iOS qualification must select beta/main and the exact expected commit SHA.")
        return True, "manual exact-source qualification"
    if event_name != "push" or ref != "refs/heads/beta":
        return True, "PR, main push, or other qualification event"
    before, after = event.get("before"), event.get("after")
    if not isinstance(before, str) or not isinstance(after, str) or after != actual_sha:
        return True, "unknown push range; retain platform check"
    paths = git_paths(before, after, repo)
    required = requires_ios(event_name, ref, paths)
    return required, (
        "native/platform/unknown change; retain iOS Simulator build"
        if required else "shared simulation/test/docs beta batch; iOS deferred, not passed"
    )


def main() -> None:
    name, ref, sha = (os.environ[k] for k in ("GITHUB_EVENT_NAME", "GITHUB_REF", "GITHUB_SHA"))
    repo = Path(os.environ["GITHUB_WORKSPACE"])
    # The exact manually requested source is a qualification prerequisite.
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip()
    if head != sha:
        raise ValueError("Checkout SHA differs from GitHub event SHA.")
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
    required, reason = evaluate(name, ref, sha, event, repo)
    with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as f:
        f.write(f"required={'true' if required else 'false'}\n")
    with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as f:
        f.write(f"\n### iOS simulator scope\n- SHA: `{sha}`\n- Decision: {reason}\n")
    print(reason)


if __name__ == "__main__":
    main()
