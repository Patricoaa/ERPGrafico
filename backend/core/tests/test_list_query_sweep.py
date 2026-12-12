"""
G43 — barrido de los listados y acciones GET con los datos demo (#583).

Complementa las pruebas de 1 contra N filas de ``test_list_query_coverage.py``: no las reemplaza.
Falla cuando la respuesta de un listado repite una misma forma de consulta, también en listados que
todavía no tienen prueba propia. Solo ve las relaciones que los datos demo pueblan y los listados que
con ellos devuelven al menos ``MIN_ROWS`` filas; no ve rutas con parámetros (``detail=True``).

``KNOWN_REPEATS`` solo se achica: al arreglar un listado, se quita y se le escribe su prueba.
"""

import re
from collections import Counter

import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import connection
from django.urls import URLResolver, get_resolver
from rest_framework.test import APIClient

pytestmark = pytest.mark.ci_gate

# Desde aquí una repetición se considera "por fila"; con menos filas no se puede distinguir.
MIN_ROWS = 3
MAX_REPEATS = 2

KNOWN_REPEATS: frozenset[str] = frozenset()

# Una precarga pide muchas filas por sus ids: la misma forma con otra relación no es "por fila".
BATCHED = re.compile(r'(?:"id"|_id") IN \(\?\)')


def _walk(patterns, prefix=""):
    for pattern in patterns:
        route = prefix + str(pattern.pattern)
        if isinstance(pattern, URLResolver):
            yield from _walk(pattern.url_patterns, route)
        else:
            yield route, pattern.callback


def _list_urls() -> dict[str, str]:
    """Listados y ``@action`` GET propias sin parámetros en la ruta."""
    urls: dict[str, str] = {}
    for route, callback in _walk(get_resolver().url_patterns):
        cls = getattr(callback, "cls", None)
        action = (getattr(callback, "actions", None) or {}).get("get")
        if cls is None or action in (None, "retrieve"):
            continue
        url = "/" + route.replace("^", "").replace("$", "").replace("\\Z", "")
        if "(?P" not in url and "<" not in url:
            name = f"{cls.__module__}.{cls.__name__}"
            urls.setdefault(name if action == "list" else f"{name}.{action}", url)
    return urls


def _row_count(data) -> int:
    """Filas de una respuesta: la lista, ``results`` o la lista más larga de un resumen."""
    if isinstance(data, list):
        return len(data)
    if not isinstance(data, dict):
        return 0
    if "results" in data:
        return len(data["results"])
    return max((len(value) for value in data.values() if isinstance(value, list)), default=0)


def _shape(sql: str) -> str:
    """The query without its values: two rows asking for the same thing give the same shape."""
    sql = re.sub(r"%s(, %s)*", "?", sql)
    sql = re.sub(r"'(?:[^']|'')*'", "?", sql)
    return re.sub(r"\b\d+(\.\d+)?\b", "?", sql)


def _repeated_queries(client: APIClient, url: str) -> tuple[int, list[tuple[int, str]]]:
    shapes: Counter[str] = Counter()

    def record(execute, sql, params, many, context):
        if not sql.startswith(("SAVEPOINT", "RELEASE", "ROLLBACK")):
            shapes[_shape(sql)] += 1
        return execute(sql, params, many, context)

    with connection.execute_wrapper(record):
        response = client.get(url, {"page_size": 50})
    if response.status_code != 200:
        return 0, []
    if not response.get("content-type", "").startswith("application/json"):
        return 0, []
    return _row_count(response.json()), [(n, sql) for sql, n in shapes.most_common() if n > MAX_REPEATS and not BATCHED.search(sql)]


def test_no_list_repeats_queries_with_demo_data(db, settings):
    settings.DEBUG = True  # setup_demo_data only runs in development
    call_command("setup_demo_data", with_transactions=True, verbosity=0)
    settings.DEBUG = False
    client = APIClient()
    client.force_authenticate(user=get_user_model().objects.create_superuser(username="sweep", password="x"))

    offenders: dict[str, list[tuple[int, str]]] = {}
    measured = set()
    for view, url in sorted(_list_urls().items()):
        rows, repeated = _repeated_queries(client, url)
        if rows < MIN_ROWS:
            continue
        measured.add(view)
        if repeated:
            offenders[view] = repeated

    assert len(measured) >= 40, f"El barrido casi no midió listados ({len(measured)}): revisa los datos demo."

    new = {view: found for view, found in offenders.items() if view not in KNOWN_REPEATS}
    assert not new, "Listados que repiten consultas por fila:\n" + "\n".join(
        f"  {view}\n" + "\n".join(f"    {n}x {sql[:160]}" for n, sql in found[:3]) for view, found in new.items()
    )
    fixed = KNOWN_REPEATS - offenders.keys()
    assert not fixed, "Ya no repiten consultas, quítalos de KNOWN_REPEATS:\n  " + "\n  ".join(sorted(fixed))
