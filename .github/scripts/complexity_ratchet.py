#!/usr/bin/env python3
"""Fail when a function is more complex than allowed (GOVERNANCE G63, ADR-0270).

New functions must stay within the limit. The ones already above it are listed with their value
in ``complexity-baseline.json`` and may only go down. Fail-closed: if the measuring tool breaks,
the step fails.

Usage (from any directory):
    python .github/scripts/complexity_ratchet.py backend
    python .github/scripts/complexity_ratchet.py frontend --update

``--update`` lowers and removes entries, and follows a function that moved to another file. It
never raises a value or adds a function: that is a manual edit, visible in the review.
"""

from __future__ import annotations

import argparse
import ast
import json
import re
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple

REPO_ROOT = Path(__file__).resolve().parents[2]
# "<file>::<qualified name>" -> complexity of each function with that name in the file.
Measures = dict[str, list[int]]

BACKEND_TEST_RE = re.compile(r"(^|/)(tests?/|tests?[_.]|conftest)")
C901_RE = re.compile(r"\((\d+) > \d+\)")


class Comparison(NamedTuple):
    errors: list[str]
    lowered: list[str]
    baseline: Measures  # what the baseline should say; only differs downwards


def _name(key: str) -> str:
    return key.partition("::")[2]


def compare(current: Measures, baseline: Measures, limit: int) -> Comparison:
    errors: list[str] = []
    lowered: list[str] = []
    result: Measures = {}
    stale = {key: sorted(v, reverse=True) for key, v in baseline.items() if key not in current}

    for key, values in sorted(current.items()):
        values = sorted(values, reverse=True)
        allowed = sorted(baseline.get(key, []), reverse=True)
        if not allowed:
            origin = next(
                (k for k, v in stale.items() if _name(k) == _name(key) and fits(values, v)), None
            )
            if origin is not None:
                del stale[origin]
                errors.append(f"{key}: moved from {origin}; run with --update")
                result[key] = values
                continue
        if fits(values, allowed):
            result[key] = values
            if values != allowed:
                lowered.append(f"{key}: {allowed} -> {values}")
            continue
        if allowed:
            result[key] = allowed
            errors.append(f"{key}: complexity {values}, allowed {allowed}")
        else:
            errors.append(f"{key}: complexity {values}, limit {limit}")

    errors += [f"{key}: no longer above the limit; run with --update" for key in stale]
    return Comparison(errors, lowered, result)


def fits(values: list[int], allowed: list[int]) -> bool:
    """Whether each value (both lists in descending order) is within its allowance."""
    return len(values) <= len(allowed) and all(
        value <= maximum for value, maximum in zip(values, allowed, strict=False)
    )


def _run(cmd: list[str], cwd: Path, ok: set[int]) -> str:
    proc = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, check=False)
    if proc.returncode not in ok:
        print(proc.stdout + proc.stderr, file=sys.stderr)
        raise SystemExit(f"::error::{cmd[0]} exited with code {proc.returncode}.")
    return proc.stdout


def qualified_names(source: str) -> dict[int, str]:
    """Line of each ``def`` -> ``Class.method`` (or ``outer.inner``)."""
    names: dict[int, str] = {}

    def visit(node: ast.AST, prefix: str) -> None:
        for child in ast.iter_child_nodes(node):
            if isinstance(child, ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef):
                name = f"{prefix}{child.name}"
                names[child.lineno] = name
                visit(child, f"{name}.")
            else:
                visit(child, prefix)

    visit(ast.parse(source), "")
    return names


def measure_backend(limit: int) -> Measures:
    root = REPO_ROOT / "backend"
    # --ignore-noqa: a `noqa` must not hide a function from the ratchet.
    cmd = ["ruff", "check", ".", "--no-cache", "--ignore-noqa", "--output-format", "json"]
    cmd += ["--select", "C901", "--config", f"lint.mccabe.max-complexity={limit}"]
    found: Measures = {}
    names: dict[str, dict[int, str]] = {}
    for finding in json.loads(_run(cmd, root, ok={0, 1})):
        file = Path(finding["filename"]).resolve().relative_to(root).as_posix()
        if finding["code"] != "C901":
            raise SystemExit(f"::error::{file}: {finding['message']}")
        if BACKEND_TEST_RE.search(file):
            continue
        if file not in names:
            names[file] = qualified_names((root / file).read_text(encoding="utf-8"))
        name = names[file][finding["location"]["row"]]
        value = int(C901_RE.search(finding["message"])[1])
        found.setdefault(f"{file}::{name}", []).append(value)
    return found


def measure_frontend(limit: int) -> Measures:
    cmd = ["node", "scripts/measure-complexity.mjs", str(limit)]
    return json.loads(_run(cmd, REPO_ROOT / "frontend", ok={0}))


# ESLint also counts `?.`, `??`, default values and JSX conditions, hence the higher limit.
SIDES: dict[str, tuple[int, Callable[[int], Measures]]] = {
    "backend": (15, measure_backend),
    "frontend": (25, measure_frontend),
}


def dump(measures: Measures) -> str:
    lines = [f"  {json.dumps(k, ensure_ascii=False)}: {v}" for k, v in sorted(measures.items())]
    return "{\n" + ",\n".join(lines) + "\n}\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("side", choices=SIDES)
    parser.add_argument("--update", action="store_true", help="lower the baseline; never raises it")
    args = parser.parse_args()

    limit, measure = SIDES[args.side]
    path = REPO_ROOT / args.side / "complexity-baseline.json"
    current = measure(limit)
    baseline = json.loads(path.read_text(encoding="utf-8"))
    result = compare(current, baseline, limit)

    if args.update:
        path.write_text(dump(result.baseline), encoding="utf-8")
        result = compare(current, result.baseline, limit)

    for line in result.lowered:
        print(f"::notice::{line} (record it with --update)")
    for line in result.errors:
        print(f"::error::{line}")
    if result.errors:
        print(
            f"Complexity limit ({args.side}: {limit}) exceeded or baseline out of date. Split the "
            "function, or see docs/90-governance/complexity-limit.md.",
            file=sys.stderr,
        )
        return 1
    print(f"Complexity ({args.side}): {len(result.baseline)} exceptions, none worse.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
