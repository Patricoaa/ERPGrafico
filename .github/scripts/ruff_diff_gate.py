#!/usr/bin/env python3
"""Fail on Ruff findings introduced on the lines a PR adds.

The global ratchet in ``ruff_ratchet.py`` protects the total number of
findings, but it cannot tell a new violation from a fixed one. This gate runs
Ruff on the files touched by a PR and keeps only the findings whose line was
added in that PR, so legacy files can be edited without inheriting their
historical debt.

``E501`` is ignored globally (3,555 legacy findings). This gate re-enables it
for the added lines only, which gives ``line-length = 100`` real teeth on new
code without raising the ratchet baseline.

Usage (from backend/):
    python ../.github/scripts/ruff_diff_gate.py --base origin/master

The script must run with the repository's backend directory as its working
directory: Ruff's import-order classification (``I001``) depends on it. Running
it from the repository root produces hundreds of false ``I001`` findings.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

HUNK_RE = re.compile(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--base",
        required=True,
        help="Git ref to diff against, e.g. origin/master.",
    )
    parser.add_argument(
        "--head",
        default="HEAD",
        help="Git ref to compare (default: HEAD).",
    )
    parser.add_argument(
        "--config",
        default="ruff.toml",
        help="Ruff configuration file, relative to --cwd (default: ruff.toml).",
    )
    parser.add_argument(
        "--ruff",
        default="ruff",
        help="Ruff executable (default: ruff).",
    )
    parser.add_argument(
        "--cwd",
        type=Path,
        default=Path("."),
        help="Working directory for git and Ruff (default: current directory).",
    )
    parser.add_argument(
        "--format-check",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Also run 'ruff format --check' on the touched files (default: on).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Report what would block but always exit 0.",
    )
    return parser.parse_args()


def run(
    cmd: list[str],
    *,
    cwd: Path,
    text: bool = True,
) -> subprocess.CompletedProcess[str] | subprocess.CompletedProcess[bytes]:
    return subprocess.run(
        cmd,
        cwd=cwd,
        capture_output=True,
        text=text,
        check=False,
    )


def changed_python_files(base: str, head: str, cwd: Path) -> list[str]:
    proc = run(
        [
            "git",
            "diff",
            "--name-only",
            "-z",
            "--diff-filter=ACMR",
            "--relative",
            f"{base}...{head}",
            "--",
            "*.py",
        ],
        cwd=cwd,
        text=False,
    )
    if proc.returncode != 0:
        stderr = proc.stderr.decode(errors="replace") if proc.stderr else ""
        print(f"::error::git diff failed: {stderr}", file=sys.stderr)
        raise SystemExit(1)

    raw = proc.stdout.decode() if proc.stdout else ""
    return [path for path in raw.split("\0") if path]


def parse_added_lines(patch: str) -> set[int]:
    """Return the new-file line numbers contained in unified diff hunks."""
    added: set[int] = set()
    for line in patch.splitlines():
        match = HUNK_RE.match(line)
        if not match:
            continue
        start = int(match.group(1))
        length = int(match.group(2) or 1)
        if length > 0:
            added.update(range(start, start + length))
    return added


def added_lines_for_file(base: str, head: str, path: str, cwd: Path) -> set[int]:
    proc = run(
        [
            "git",
            "diff",
            "-U0",
            "--relative",
            "--no-color",
            f"{base}...{head}",
            "--",
            path,
        ],
        cwd=cwd,
    )
    if proc.returncode != 0:
        stderr = proc.stderr or ""
        print(f"::error::git diff failed for {path}: {stderr}", file=sys.stderr)
        raise SystemExit(1)
    return parse_added_lines(proc.stdout or "")


def run_ruff_json(
    files: list[str],
    *,
    extra_args: list[str],
    config: str,
    ruff: str,
    cwd: Path,
) -> list[dict[str, object]]:
    cmd = [
        ruff,
        "check",
        "--no-cache",
        "--force-exclude",
        "--output-format",
        "json",
        "--config",
        config,
        *extra_args,
        *files,
    ]
    proc = run(cmd, cwd=cwd)

    if proc.returncode >= 2:
        if proc.stdout:
            print(proc.stdout)
        if proc.stderr:
            print(proc.stderr, file=sys.stderr)
        print(
            f"::error::Ruff exited with code {proc.returncode}; refusing to pass the diff gate.",
            file=sys.stderr,
        )
        raise SystemExit(1)

    try:
        findings = json.loads(proc.stdout or "[]")
    except json.JSONDecodeError as exc:
        print(proc.stdout, file=sys.stderr)
        print(
            f"::error::Ruff produced invalid JSON ({exc}); refusing to pass the diff gate.",
            file=sys.stderr,
        )
        raise SystemExit(1) from exc

    if not isinstance(findings, list):
        print(
            "::error::Ruff JSON output is not a list; refusing to pass the diff gate.",
            file=sys.stderr,
        )
        raise SystemExit(1)

    return findings


def escape_command_data(value: str) -> str:
    return value.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def normalize_filename(filename: str, cwd: Path) -> str:
    """Map a Ruff filename to the cwd-relative form used by ``git diff``.

    Ruff reports absolute paths even when it receives relative ones, so the
    lookup against ``added_by_file`` must normalize before comparing.
    """
    path = Path(filename)
    if not path.is_absolute():
        return path.as_posix()
    try:
        return path.resolve().relative_to(cwd.resolve()).as_posix()
    except ValueError:
        return path.as_posix()


def repo_relative_path(path: str, cwd: Path) -> str:
    repo_root = Path(__file__).resolve().parents[2]
    absolute = (cwd / path).resolve()
    try:
        return absolute.relative_to(repo_root).as_posix()
    except ValueError:
        return Path(path).as_posix()


def annotate(finding: dict[str, object], cwd: Path) -> None:
    filename = str(finding.get("filename", ""))
    location = finding.get("location") or {}
    if not isinstance(location, dict):
        location = {}
    row = int(location.get("row", 1))
    column = int(location.get("column", 1))
    code = str(finding.get("code", "unknown"))
    message = escape_command_data(str(finding.get("message", "")))
    display = repo_relative_path(filename, cwd)
    print(f"::error file={display},line={row},col={column}::{code} {message}")


def run_format_check(
    files: list[str],
    *,
    config: str,
    ruff: str,
    cwd: Path,
) -> int:
    cmd = [
        ruff,
        "format",
        "--check",
        "--no-cache",
        "--force-exclude",
        "--config",
        config,
        *files,
    ]
    proc = run(cmd, cwd=cwd)

    if proc.returncode >= 2:
        if proc.stdout:
            print(proc.stdout)
        if proc.stderr:
            print(proc.stderr, file=sys.stderr)
        print(
            f"::error::Ruff format exited with code {proc.returncode}; "
            "refusing to pass the diff gate.",
            file=sys.stderr,
        )
        return 1

    if proc.returncode == 1:
        if proc.stdout:
            print(proc.stdout)
        if proc.stderr:
            print(proc.stderr, file=sys.stderr)
        print(
            "::error::Ruff format would reformat touched files. "
            f"Run 'cd backend && {ruff} format {' '.join(files)}'.",
            file=sys.stderr,
        )
        return 1

    return 0


def main() -> int:
    args = parse_args()
    cwd = args.cwd.resolve()

    files = changed_python_files(args.base, args.head, cwd)
    if not files:
        print("No Python files changed; diff gate skipped.")
        return 0

    added_by_file = {path: added_lines_for_file(args.base, args.head, path, cwd) for path in files}

    findings = run_ruff_json(
        files,
        extra_args=[],
        config=args.config,
        ruff=args.ruff,
        cwd=cwd,
    )
    findings += run_ruff_json(
        files,
        extra_args=[
            "--select",
            "E501",
            "--config",
            "lint.ignore = []",
            "--config",
            "lint.extend-select = []",
        ],
        config=args.config,
        ruff=args.ruff,
        cwd=cwd,
    )

    new_findings = []
    for finding in findings:
        filename = normalize_filename(str(finding.get("filename", "")), cwd)
        location = finding.get("location") or {}
        row = int(location.get("row", 0)) if isinstance(location, dict) else 0
        if row in added_by_file.get(filename, set()):
            new_findings.append(finding)

    new_findings.sort(
        key=lambda finding: (
            str(finding.get("filename", "")),
            int((finding.get("location") or {}).get("row", 0)),
            str(finding.get("code", "")),
        )
    )

    status = 0
    for finding in new_findings:
        annotate(finding, cwd)

    if new_findings:
        print(
            f"::error::Ruff diff gate found {len(new_findings)} finding(s) on added lines.",
            file=sys.stderr,
        )
        status = 1

    if args.format_check:
        format_status = run_format_check(
            files,
            config=args.config,
            ruff=args.ruff,
            cwd=cwd,
        )
        status = status or format_status

    if args.dry_run and status:
        print("::warning::Dry run: the gate would have failed.")
        return 0

    if not new_findings and (not args.format_check or status == 0):
        print(f"Ruff diff gate passed ({len(files)} file(s) checked).")

    return status


if __name__ == "__main__":
    raise SystemExit(main())
