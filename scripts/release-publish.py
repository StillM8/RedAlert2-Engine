#!/usr/bin/env python3
"""Fail-closed, exact-source publication policy for the release workflow.

No network/write actions are taken on import. The workflow runs this trusted
policy from the workflow-definition commit, not a caller-selected build ref.
"""
from __future__ import annotations

import os
from pathlib import Path
import re
import subprocess
import sys


class ReleaseError(RuntimeError):
    pass


SHA = re.compile(r"^[0-9a-f]{40}$")
REPO = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")


def run(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(args, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)


def checked(*args: str) -> str:
    result = run(*args)
    if result.returncode != 0:
        raise ReleaseError(f"{' '.join(args[:3])} failed: {result.stderr.strip() or result.returncode}")
    return result.stdout


def validate_identity(tag: str, source_sha: str) -> str:
    if not SHA.fullmatch(source_sha):
        raise ReleaseError("Publication requires an exact 40-character source commit SHA.")
    ref = f"refs/tags/{tag}"
    if not tag or run("git", "check-ref-format", ref).returncode != 0:
        raise ReleaseError(f"Invalid release tag: {tag!r}")
    return ref


def verify_remote_tag(tag: str, source_sha: str, *, required: bool = False) -> bool:
    """Read live origin, including the peeled object of an annotated tag.

    False means confirmed absent, never an ambiguous network/auth failure.
    A lightweight tag and an annotated tag must both resolve to source_sha.
    """
    ref = validate_identity(tag, source_sha)
    peeled = f"{ref}^{{}}"
    result = run("git", "ls-remote", "--exit-code", "origin", ref, peeled)
    if result.returncode == 2 and not result.stdout.strip():
        if required:
            raise ReleaseError(f"Release tag {tag} no longer exists; refusing to publish.")
        return False
    if result.returncode != 0:
        raise ReleaseError(f"Could not verify live release tag {tag}; refusing to publish.")
    refs: dict[str, str] = {}
    for line in result.stdout.splitlines():
        parts = line.split("\t")
        if len(parts) != 2 or not SHA.fullmatch(parts[0]) or parts[1] not in (ref, peeled) or parts[1] in refs:
            raise ReleaseError(f"Ambiguous live tag response for {tag}; refusing to publish.")
        refs[parts[1]] = parts[0]
    if ref not in refs:
        raise ReleaseError(f"Missing exact tag ref for {tag}; refusing to publish.")
    actual = refs.get(peeled, refs[ref])
    if actual != source_sha:
        raise ReleaseError(
            f"Release tag {tag} points to {actual}, not requested source {source_sha}. "
            "Use a new version/tag; existing release assets were not authorized for a different source."
        )
    return True


def release_exists(repo: str, tag: str) -> bool:
    # An authenticated repository release listing also includes visible draft
    # releases. Do not mistake a network/API failure for "release not found".
    tags = checked("gh", "api", "--paginate", f"repos/{repo}/releases?per_page=100", "--jq", ".[].tag_name")
    matches = tags.splitlines().count(tag)
    if matches > 1:
        raise ReleaseError(f"More than one release record uses {tag}; refusing to publish.")
    return matches == 1


def ensure_tag(repo: str, tag: str, source_sha: str, exists: bool, release_present: bool) -> None:
    if exists:
        return
    if release_present:
        raise ReleaseError(f"A release record already uses {tag} but its git tag is absent; restore/verify its source or use a new version.")
    # Explicitly create the missing tag at the exact commit, only if absent.
    # GitHub does not overwrite an existing ref with this POST. Never use
    # release create's implicit tag creation or force-update a release ref.
    ref = f"refs/tags/{tag}"
    result = run("gh", "api", "--method", "POST", f"repos/{repo}/git/refs",
                 "-f", f"ref={ref}", "-f", f"sha={source_sha}")
    # A racing creation may already have succeeded. Accept only an observed
    # live ref at exactly the requested commit, irrespective of POST status.
    try:
        verify_remote_tag(tag, source_sha, required=True)
    except ReleaseError as error:
        if result.returncode != 0:
            raise ReleaseError(f"Could not create/verify release tag {tag}: {error}") from error
        raise


def write_notes(path: Path, source_sha: str) -> None:
    path.write_text(
        "Open RTS Engine build — a cross-platform engine for user-provided Red Alert 2, "
        "Yuri's Revenge and compatible mod content.\n\n"
        f"Build source: `{source_sha}`.\n\n"
        "Includes Android APK, Windows portable/setup EXEs, Linux AppImage/DEB/RPM/portable archive, "
        "Intel and Apple Silicon macOS DMGs/app zips, and SHA-256 checksums.\n\n"
        "**Signing and distribution:** These notes do not establish production signing for every artifact. "
        "The Android packaging job verifies the APK signature; a DEVELOPMENT-named APK uses a temporary "
        "key and is not suitable for production updates. Review the actual Windows and macOS platform "
        "verification results for their signing modes. Linux package-signature verification and macOS notarization "
        "are not established by this workflow. Operating systems may warn about these downloads. "
        "SHA-256 checksums verify downloaded bytes, not publisher identity or gameplay readiness.\n",
        encoding="utf-8",
    )


def verified_assets(directory: Path) -> list[str]:
    """Verify the downloaded artifacts against the generated checksum manifest."""
    manifest = directory / "SHA256SUMS.txt"
    if not manifest.is_file() or manifest.is_symlink():
        raise ReleaseError("Downloaded release checksum manifest is missing.")
    entries: dict[str, str] = {}
    for line in manifest.read_text(encoding="utf-8").splitlines():
        # The workflow uses fixed ASCII names, never arbitrary input paths.
        match = re.fullmatch(r"([0-9a-f]{64})  ([A-Za-z0-9_.-]+)", line)
        if not match:
            raise ReleaseError("Malformed downloaded release checksum manifest.")
        digest, name = match.groups()
        if name in entries or name == "SHA256SUMS.txt" or name.endswith(".idsig") or name in (".", ".."):
            raise ReleaseError("Unexpected or duplicate downloaded release checksum entry.")
        entries[name] = digest
    if not entries:
        raise ReleaseError("Downloaded release checksum manifest is empty.")
    expected = set(entries) | {"SHA256SUMS.txt"}
    actual = {p.name for p in directory.iterdir()}
    if actual != expected or any(not p.is_file() or p.is_symlink() or p.stat().st_size == 0 for p in directory.iterdir()):
        raise ReleaseError("Downloaded release artifacts do not match the checksum manifest.")
    # Invoke the same ordinary SHA-256 verifier, from the directory holding
    # the checked path-only manifest. No asset is uploaded before this check.
    result = subprocess.run(["sha256sum", "--check", "--strict", manifest.name], cwd=directory,
                            text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if result.returncode:
        raise ReleaseError(f"Downloaded release checksum verification failed: {result.stdout.strip()}")
    return [str(directory / name) for name in sorted(expected)]


def publish(repo: str, tag: str, version: str, source_sha: str, prerelease: bool, assets_dir: Path, notes_path: Path) -> None:
    if not REPO.fullmatch(repo):
        raise ReleaseError("Expected owner/repository for release publication.")
    if tag not in (f"engine-v{version}", f"ra2-v{version}"):
        raise ReleaseError("Release tag does not match the requested version.")
    tag_present = verify_remote_tag(tag, source_sha)
    assets = verified_assets(assets_dir)
    release_present = release_exists(repo, tag)
    ensure_tag(repo, tag, source_sha, tag_present, release_present)
    write_notes(notes_path, source_sha)

    # Re-read the live ref immediately before every release mutation. In
    # particular, a delayed build must not edit an old release or clobber its
    # assets after a concurrent owner/workflow changes the tag.
    verify_remote_tag(tag, source_sha, required=True)
    common = ("--repo", repo, "--title", f"Open RTS Engine {version}", "--notes-file", str(notes_path),
              f"--prerelease={'true' if prerelease else 'false'}", "--verify-tag")
    if release_present:
        checked("gh", "release", "edit", tag, *common)
    else:
        checked("gh", "release", "create", tag, *common, "--target", source_sha)
    verify_remote_tag(tag, source_sha, required=True)
    checked("gh", "release", "upload", tag, *assets, "--repo", repo, "--clobber")
    verify_remote_tag(tag, source_sha, required=True)


def main() -> None:
    if len(sys.argv) != 2 or sys.argv[1] not in ("check", "publish"):
        raise ReleaseError("Usage: release-publish.py check|publish")
    enabled = os.environ.get("PUBLISH_RELEASE")
    if enabled == "false":
        print("Publication disabled; no tag or release operations.")
        return
    if enabled != "true":
        raise ReleaseError("Publication mode must be explicitly true or false.")
    # The workflow-definition revision is the trusted publishing policy.
    # Build-source jobs can package any requested commit with read-only access,
    # but the contents-write publisher does not execute their source code.
    policy_sha = os.environ["RELEASE_POLICY_SHA"]
    if not SHA.fullmatch(policy_sha) or checked("git", "rev-parse", "HEAD").strip() != policy_sha:
        raise ReleaseError("Publishing policy checkout does not match the workflow revision.")
    tag, source = os.environ["TAG"], os.environ["SOURCE_SHA"]
    if sys.argv[1] == "check":
        verify_remote_tag(tag, source)
        print(f"Release tag preflight passed for {tag} at requested source {source}.")
        return
    prerelease = os.environ["PRERELEASE"]
    if prerelease not in ("true", "false"):
        raise ReleaseError("Invalid prerelease setting.")
    publish(os.environ["GITHUB_REPOSITORY"], tag, os.environ["VERSION"], source,
            prerelease == "true", Path("release-assets"), Path(os.environ["RUNNER_TEMP"]) / "notes.md")


if __name__ == "__main__":
    try:
        main()
    except (ReleaseError, OSError, KeyError, ValueError) as error:
        # Keep multiline provider errors inside one workflow annotation.
        message = str(error).replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
        print(f"::error::{message}", file=sys.stderr)
        sys.exit(1)
