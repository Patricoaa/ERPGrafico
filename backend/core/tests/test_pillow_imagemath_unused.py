"""The pip-audit ignore for pillow GHSA-rr9w-vmjp-9cg9 is only valid while ImageMath is unused.

If this fails, someone started using `PIL.ImageMath`: the crash (INT32_MIN / -1) becomes reachable,
so remove the `--ignore-vuln` in .github/workflows/pipeline.yml or stop using ImageMath.
"""

from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
SKIP_DIRS = {"venv", ".venv", "node_modules", "migrations", "__pycache__"}


def test_backend_does_not_use_pillow_imagemath():
    me = Path(__file__).resolve()
    offenders = [
        str(path.relative_to(BACKEND))
        for path in BACKEND.rglob("*.py")
        if path.resolve() != me
        and not SKIP_DIRS.intersection(path.relative_to(BACKEND).parts)
        and "ImageMath" in path.read_text(encoding="utf-8", errors="ignore")
    ]
    assert offenders == []
