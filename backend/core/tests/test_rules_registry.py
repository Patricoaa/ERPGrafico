"""
Registro de reglas (ADR-0176).

`GOVERNANCE.md` es la fuente única: cada regla es una fila
`| ID | Inv | Regla | Estado | Control |`. Estos tests impiden que el documento vuelva a declarar
controles que no existen o que una regla desaparezca sin dejar rastro. Comprueban que el control
existe, no que cubra toda la regla: eso sigue siendo revisión humana.
"""

import re
from pathlib import Path
from typing import NamedTuple

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

REPO_ROOT = Path(settings.BASE_DIR).parent
GOVERNANCE_DIR = REPO_ROOT / "docs" / "90-governance"
GOVERNANCE = GOVERNANCE_DIR / "GOVERNANCE.md"
OBJECTIVES = GOVERNANCE_DIR / "objectives.md"
ADR = REPO_ROOT / "docs" / "10-architecture" / "adr" / "0176-fuente-unica-de-reglas.md"

# Entrada de cada sesión de agente (AGENTS.md + CLAUDE.md). Subirlo es una decisión, no un ajuste.
MAX_ENTRY_BYTES = 11_100

BASELINE = Path(__file__).parent / "data" / "docs_broken_paths.txt"
LIVE_DOC_DIRS = (
    "00-context",
    "10-architecture",
    "20-contracts",
    "30-playbooks",
    "40-quality",
    "90-governance",
)
CITED_PATH_RE = re.compile(
    r"`((?:frontend|backend|features|components|lib|hooks|app)/[\w./()\[\]@-]+"
    r"\.(?:tsx|ts|py|mjs|css))(?::\d+(?:-\d+)?)?`"
)
# Rutas de plantilla ("features/[name]/…"): no citan un archivo concreto.
PLACEHOLDER_RE = re.compile(r"\[(?:name|Name|feature|app|entity)\]|\.\.\.|00XX")

STATUSES = {"verificada", "sin-verificar"}
# Último número asignado. Los números no se reutilizan: súbelo al añadir una regla.
LAST_RULE = 61
ROW_RE = re.compile(r"^\|\s*(G\d+)\s*\|")


class Rule(NamedTuple):
    id: str
    invariant: str
    text: str
    status: str
    control: list[str]


def parse_rules(text: str) -> list[Rule]:
    rules = []
    for line in text.splitlines():
        match = ROW_RE.match(line)
        if not match:
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if len(cells) != 5:
            raise ValueError(f"{match.group(1)}: la fila debe tener 5 columnas: {line}")
        rule_id, invariant, body, status, control = cells
        rules.append(Rule(rule_id, invariant, body, status, re.findall(r"`([^`]+)`", control)))
    return rules


def _rules() -> list[Rule]:
    return parse_rules(GOVERNANCE.read_text(encoding="utf-8"))


def _live_docs() -> list[Path]:
    docs = [REPO_ROOT / name for name in ("AGENTS.md", "CLAUDE.md", "DESIGN.md")]
    for folder in LIVE_DOC_DIRS:
        docs += (REPO_ROOT / "docs" / folder).rglob("*.md")
    # Los ADR son historia: pueden citar archivos que ya no existen.
    return [d for d in docs if "adr" not in d.relative_to(REPO_ROOT).parts]


def broken_code_paths() -> set[str]:
    """Entradas "<doc>::<ruta citada>" cuyo archivo no existe."""
    broken = set()
    for doc in _live_docs():
        for cited in CITED_PATH_RE.findall(doc.read_text(encoding="utf-8")):
            if PLACEHOLDER_RE.search(cited):
                continue
            if not any((REPO_ROOT / p / cited).is_file() for p in ("", "frontend", "backend")):
                broken.add(f"{doc.relative_to(REPO_ROOT).as_posix()}::{cited}")
    return broken


def test_rule_ids_are_unique_and_status_valid():
    rules = _rules()
    assert rules, "GOVERNANCE.md no tiene reglas en formato de tabla"
    ids = [r.id for r in rules]
    assert len(ids) == len(set(ids))
    assert {r.status for r in rules} <= STATUSES


def test_verified_rules_point_to_existing_controls():
    missing = [
        (r.id, r.control)
        for r in _rules()
        if r.status == "verificada"
        and (not r.control or any(not (REPO_ROOT / p).is_file() for p in r.control))
    ]
    assert missing == []


def test_every_invariant_is_marked():
    assert {r.invariant for r in _rules()} - {"—"} == {f"I{n}" for n in range(1, 15)}


def test_no_rule_number_disappears_without_a_record():
    """Un número vive en GOVERNANCE, en objectives.md o retirado en ADR-0176."""
    present = {r.id for r in _rules()}
    elsewhere = OBJECTIVES.read_text(encoding="utf-8") + ADR.read_text(encoding="utf-8")
    present |= set(re.findall(r"\bG\d+\b", elsewhere))
    assert [f"G{n}" for n in range(1, LAST_RULE + 1) if f"G{n}" not in present] == []


def test_parser_rejects_row_with_extra_column():
    with pytest.raises(ValueError, match="G1"):
        parse_rules("| G1 | — | a | b | verificada | — |")


def test_agents_repeats_invariants_verbatim():
    """AGENTS.md es la única copia permitida de las invariantes, y debe ser literal."""
    lines = (REPO_ROOT / "AGENTS.md").read_text(encoding="utf-8").splitlines()
    expected = [f"- {r.invariant} · {r.text}" for r in _rules() if r.invariant != "—"]
    copied = [line for line in lines if re.match(r"- I\d+ · ", line)]
    assert sorted(copied) == sorted(expected)


def test_claude_md_imports_the_common_entry():
    assert "@AGENTS.md" in (REPO_ROOT / "CLAUDE.md").read_text(encoding="utf-8").splitlines()


def test_entry_files_stay_small():
    size = sum((REPO_ROOT / name).stat().st_size for name in ("AGENTS.md", "CLAUDE.md"))
    assert size <= MAX_ENTRY_BYTES


def test_cited_code_paths_do_not_regress():
    """La lista heredada solo puede disminuir."""
    known = set(BASELINE.read_text(encoding="utf-8").splitlines())
    current = broken_code_paths()
    assert sorted(current - known) == [], "rutas citadas que no existen"
    assert sorted(known - current) == [], "ya resueltas: quítalas de la lista"


@pytest.mark.parametrize(
    "path, is_template",
    [
        ("features/[feature]/api/types.ts", True),
        ("features/[name]/entity-view/[Name].stories.tsx", True),
        ("backend/[app]/tasks.py", True),
        ("frontend/.../Modal.tsx", True),
        ("frontend/app/(dashboard)/orders/[id]/page.tsx", False),
    ],
)
def test_template_paths_are_not_treated_as_citations(path, is_template):
    assert bool(PLACEHOLDER_RE.search(path)) is is_template
