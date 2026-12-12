#!/usr/bin/env python3
"""Fail when the number of Ruff findings exceeds the recorded baseline.

The ratchet is intentionally fail-closed: if Ruff cannot run, exits with an
error, or prints invalid JSON, the step fails. A broken linter must never be
indistinguishable from a clean repository.

Usage (from backend/):
    python ../.github/scripts/ruff_ratchet.py --baseline 212
"""

from __future__ import annotations

import argparse
import collections
import json
import subprocess
import sys
from pathlib import Path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--baseline",
        type=int,
        required=True,
        help="Maximum number of findings allowed by the ratchet.",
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
        help="Working directory where Ruff runs (default: current directory).",
    )
    return parser.parse_args()


def run_ruff(args: argparse.Namespace) -> tuple[int, list[dict[str, object]]]:
    cmd = [
        args.ruff,
        "check",
        ".",
        "--no-cache",
        "--output-format",
        "json",
        "--config",
        args.config,
    ]
    proc = subprocess.run(
        cmd,
        cwd=args.cwd,
        capture_output=True,
        text=True,
        check=False,
    )

    if proc.returncode >= 2:
        if proc.stdout:
            print(proc.stdout)
        if proc.stderr:
            print(proc.stderr, file=sys.stderr)
        print(
            f"::error::Ruff exited with code {proc.returncode}; refusing to pass the ratchet.",
            file=sys.stderr,
        )
        raise SystemExit(1)

    try:
        findings = json.loads(proc.stdout)
    except json.JSONDecodeError as exc:
        print(proc.stdout, file=sys.stderr)
        print(
            f"::error::Ruff produced invalid JSON ({exc}); refusing to pass the ratchet.",
            file=sys.stderr,
        )
        raise SystemExit(1) from exc

    if not isinstance(findings, list):
        print(
            "::error::Ruff JSON output is not a list; refusing to pass the ratchet.",
            file=sys.stderr,
        )
        raise SystemExit(1)

    return proc.returncode, findings


def main() -> int:
    args = parse_args()
    _, findings = run_ruff(args)
    count = len(findings)

    print(f"Ruff findings: {count} (baseline {args.baseline})")

    if count > args.baseline:
        counter = collections.Counter(str(finding.get("code", "unknown")) for finding in findings)
        for code, occurrences in counter.most_common():
            print(f"  {occurrences:5d}  {code}")
        print(
            f"::error::New Ruff findings introduced ({count} > {args.baseline}). "
            "Run 'cd backend && ruff check . --fix' locally.",
            file=sys.stderr,
        )
        return 1

    if count < args.baseline:
        print(
            f"::warning::Ruff reports {count} findings but the baseline is "
            f"{args.baseline}; lower RUFF_BASELINE to {count} in the workflow.",
            file=sys.stderr,
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
