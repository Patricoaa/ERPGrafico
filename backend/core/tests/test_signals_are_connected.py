"""Un `signals.py` que nadie importa no hace nada, y no avisa.

En junio de 2026 un arreglo masivo de lint borró esos imports por «sin uso» y desconectó en
silencio los de contacts, workflow y accounting.
"""

import ast
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[2]
APPS_WITH_SIGNALS = sorted(path.parent.name for path in BACKEND.glob("*/signals.py"))


@pytest.mark.parametrize("app", APPS_WITH_SIGNALS)
def test_app_config_imports_its_signals(app):
    tree = ast.parse((BACKEND / app / "apps.py").read_text())
    imported = {
        alias.name
        for node in ast.walk(tree)
        if isinstance(node, ast.Import)
        for alias in node.names
    }
    assert f"{app}.signals" in imported, f"{app}/apps.py no importa {app}.signals en ready()"
