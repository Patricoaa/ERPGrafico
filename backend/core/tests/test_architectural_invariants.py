import ast
import os
import re
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate


# ---------------------------------------------------------------------------
# T-108 / ADR-0022 — Excepciones de entidades searchables NO modal-on-list.
#
# `DRAWER_ENTITIES`: entidades que NO tienen una página de lista propia.
#   Viven como drawer (componente de detalle abierto desde otra lista) o como
#   tab/sección dentro de una página padre. No existe ruta standalone, así que
#   no pueden mapearse ni tener `detail_url_pattern` real. Se omiten de ambos
#   invariantes (T-79 y T-103).
#
# `DRAWER_DETAIL_ENTITIES`: entidades que SÍ tienen página de lista propia
#   (su `list_url` se valida contra `searchableEntityRoutes.ts`), pero cuyo
#   detalle es un drawer o una pestaña abierta por deep link (`?selected`) —
#   no existe `[id]/page.tsx` real. Se omiten solo del invariante de rutas de
#   detalle (T-79). Budget y payroll entran aquí al dejar de ser standalone
#   (ADR-0022, ADR-0152).
#
# Cualquier alta/baja aquí DEBE reflejarse en docs/10-architecture/adr/0022.
# ---------------------------------------------------------------------------
DRAWER_ENTITIES: set[str] = {
    "contacts.partnertransaction",  # tab en el perfil de socio
    "contacts.profitdistributionresolution",  # tab en /finances/partners/distributions
    "treasury.bankloan",  # tab dentro del hub /treasury/bank-center/[bankId]
    "treasury.creditcardstatement",  # tab del hub /treasury/bank-center/[bankId]
    "treasury.cardpurchasegroup",  # tab del hub /treasury/bank-center/[bankId]
    "treasury.cardpurchaseinstallment",  # tab del hub /treasury/bank-center/[bankId]
    "treasury.loaninstallment",  # tab del hub /treasury/bank-center/[bankId]
    "treasury.creditline",  # tab del hub /treasury/bank-center/[bankId]
    "hr.payrollconcept",  # tab en /hr/settings/concepts
    "treasury.posterminal",  # configuración de cajas POS, sin ficha documental propia
}

DRAWER_DETAIL_ENTITIES: set[str] = {
    "accounting.budget",  # lista /finances/budgets/list; detalle en pestaña con ?selected (ADR-0022)
    "production.bom",  # lista /production/boms; detalle en drawer
    "treasury.check",  # lista /treasury/operaciones/checks; detalle en drawer
    "treasury.paymentmethod",  # lista /treasury/operaciones/methods; detalle en drawer
    "treasury.treasurymovement",  # lista /treasury/operaciones/movements; detalle en drawer
    "treasury.treasuryaccount",  # lista /treasury/operaciones/accounts; detalle en drawer
    "hr.absence",  # lista /hr/absences; detalle en drawer
    "hr.employeemovement",  # lista /hr/movements; detalle en drawer (ADR-0156)
    "hr.payroll",  # lista /hr/payrolls; detalle en pestaña con ?selected (ADR-0022)
    "sales.saledelivery",  # lista /sales/dtes/fulfillment; detalle en drawer (ADR-0090)
    "sales.salereturn",  # lista /sales/dtes/fulfillment; detalle en drawer (ADR-0090)
    "purchasing.purchasereceipt",  # lista /purchasing/dtes/fulfillment; detalle en drawer (ADR-0090)
    "purchasing.purchasereturn",  # lista /purchasing/dtes/fulfillment; detalle en drawer (ADR-0090)
    "inventory.inventorydocument",  # lista /inventory/operations/manual-operations; detalle en drawer
}


def _route_matches(pattern: str, route: str) -> bool:
    """`route` is an App Router path with dynamic segments as `{id}`: they match any value.
    The query (`?open=label:{id}`, ADR-0168) is not part of the route."""
    pattern_parts, route_parts = pattern.split("?")[0].strip("/").split("/"), route.strip("/").split("/")
    return len(pattern_parts) == len(route_parts) and all(
        r == "{id}" or r == p for p, r in zip(pattern_parts, route_parts)
    )


@pytest.mark.django_db
class TestArchitecturalInvariants:
    def get_backend_python_files(self):
        backend_dir = settings.BASE_DIR
        py_files = []
        for root, dirs, files in os.walk(backend_dir):
            if ".venv" in root or "venv" in root or "__pycache__" in root:
                continue
            if "migrations" in root or "tests" in root:
                continue
            for file in files:
                if file.endswith(".py"):
                    py_files.append(os.path.join(root, file))
        return py_files

    def test_no_class_name_discrimination(self):
        """
        __class__.__name__ en comparaciones retorna 0 en backend (excluye migrations/, tests/).

        Analiza solo código ejecutable vía AST (nodos `ast.Compare`) para no
        confundir docstrings/string literals que documentan el antipatrón.
        """
        py_files = self.get_backend_python_files()
        forbidden = re.compile(r"__class__\.__name__\s*(?:in|==)")

        violations = []
        for filepath in py_files:
            with open(filepath, "r", encoding="utf-8") as f:
                try:
                    tree = ast.parse(f.read(), filename=filepath)
                except SyntaxError:
                    continue
            for node in ast.walk(tree):
                if isinstance(node, ast.Compare):
                    src_segment = ast.unparse(node)
                    if forbidden.search(src_segment):
                        violations.append(f"{filepath}:{node.lineno} -> {src_segment}")

        assert not violations, (
            f"Se encontraron discriminaciones por __class__.__name__ en: {violations}"
        )

    def test_no_isinstance_for_polymorphism(self):
        """
        isinstance(x, ConcreteModel) para discriminación retorna 0 fuera de serializers.py/admin.py.
        """
        py_files = self.get_backend_python_files()

        whitelisted_types = {
            "int",
            "str",
            "list",
            "dict",
            "bool",
            "float",
            "tuple",
            "set",
            "Decimal",
            "date",
            "datetime",
            "timedelta",
            "Exception",
            "type",
            "models.Model",
            "SearchableEntity",
        }

        pattern = re.compile(r"isinstance\([^,]+,\s*([A-Za-z0-9_.]+)\)")

        violations = []
        for filepath in py_files:
            if (
                filepath.endswith("serializers.py")
                or filepath.endswith("admin.py")
                or filepath.endswith("registry.py")
            ):
                continue

            with open(filepath, "r", encoding="utf-8") as f:
                lines = f.readlines()
                for i, line in enumerate(lines):
                    for match in pattern.finditer(line):
                        type_name = match.group(1)
                        if type_name not in whitelisted_types and "Exception" not in type_name:
                            violations.append(f"{filepath}:{i + 1} -> {line.strip()}")

        if violations:
            print("isinstance() con modelos de dominio encontrados:")
            for v in violations[:10]:
                print(v)

        assert not any("Sale" in v or "Purchase" in v or "Document" in v for v in violations), (
            f"Se encontraron isinstance() con modelos de dominio: {violations[:5]}"
        )

    def test_all_apps_register_at_least_one_entity(self):
        """
        Las apps de dominio están en UniversalRegistry.

        `workflow` se excluye por diseño (T-102, Camino B): workflow.Task no
        tiene página de ruta propia — vive en el TaskInbox del DashboardShell,
        por lo que no se registra como SearchableEntity (ver workflow/apps.py).
        """
        from core.registry import UniversalRegistry

        expected_apps = {
            "core",
            "accounting",
            "inventory",
            "treasury",
            "tax",
            "sales",
            "purchasing",
            "hr",
            "contacts",
            "billing",
            "production",
        }

        registered_labels = UniversalRegistry.all_labels()
        registered_apps = {label.split(".")[0] for label in registered_labels}

        missing_apps = expected_apps - registered_apps

        assert not missing_apps, f"Apps que faltan en UniversalRegistry: {missing_apps}"

    def test_views_under_20_lines(self):
        """
        Las vistas (views.py) deben tener métodos cortos (<= 20 líneas) — regla #9 de CLAUDE.md.
        Ratchet: el número de violaciones NO puede crecer. Reducirlo iterativamente.
        Las excepciones viven en VIEW_DEBT_WHITELIST como "archivo:función" y no deben crecer.
        """
        # Deuda conocida, por archivo y función para que un homónimo nuevo no quede exento.
        # NO añadir nuevas entradas (ADR-0118): reducir la lista al mover cada una a services.py.
        VIEW_DEBT_WHITELIST: tuple[str, ...] = (
            "sales/draft_cart_views.py:destroy",
            "core/views.py:perform_update",
        )

        py_files = self.get_backend_python_files()
        view_files = [f for f in py_files if f.endswith("views.py")]

        violations = []
        for filepath in view_files:
            with open(filepath, "r", encoding="utf-8") as f:
                try:
                    tree = ast.parse(f.read(), filename=filepath)
                    for node in ast.walk(tree):
                        if isinstance(node, ast.FunctionDef):
                            if hasattr(node, "end_lineno") and node.end_lineno:
                                lines_of_code = node.end_lineno - node.lineno
                                if lines_of_code > 20 and not f"{filepath}:{node.name}".endswith(VIEW_DEBT_WHITELIST):
                                    violations.append(
                                        f"{filepath}:{node.lineno} -> def {node.name}() tiene {lines_of_code} líneas."
                                    )
                except SyntaxError:
                    pass

        if violations:
            print("Vistas largas (añadir a VIEW_DEBT_WHITELIST si son legacy, luego refactorizar):")
            for v in violations[:20]:
                print(v)

        assert not violations, (
            f"Se encontraron {len(violations)} vistas con >20 líneas. "
            "Extrae la lógica a services.py o añade el nombre a VIEW_DEBT_WHITELIST con justificación."
        )

    def test_search_routes_match_app_router(self):
        """
        T-79: cada SearchableEntity.detail_url_pattern en el UniversalRegistry
        debe corresponder a un page.tsx real en el App Router de Next.js.

        Algoritmo:
        1. Descubrir todos los page.tsx bajo frontend/app/(dashboard)/.
        2. Convertir la ruta de filesystem a patrón de URL canónico:
           - segmentos [xxx] se normalizan a {id}.
        3. Para cada entidad, verificar que su detail_url_pattern coincide segmento a
           segmento: un segmento dinámico de la ruta acepta cualquier valor, así
           `/d/billing.invoice/{id}` cae en el resolvedor genérico `/d/[label]/[id]`
           (ADR-0080).
        Entidades drawer/tab-only (DRAWER_ENTITIES / DRAWER_DETAIL_ENTITIES,
        ver ADR-0022) se omiten: su detalle vive en un drawer, no en una página.
        """
        from core.registry import UniversalRegistry

        # BASE_DIR → directorio backend. Frontend está un nivel arriba.
        backend_dir = Path(settings.BASE_DIR)
        frontend_dir = backend_dir.parent / "frontend" / "app" / "(dashboard)"

        if not frontend_dir.exists():
            pytest.skip(f"Directorio frontend no encontrado: {frontend_dir}")

        # Construir mapa: ruta_filesystem → patrón_url_canónico
        # Ejemplo: sales/orders/[id]/page.tsx → /sales/orders/{id}
        dynamic_segment_re = re.compile(r"^\[.+\]$")
        router_patterns: set[str] = set()

        for page_file in frontend_dir.rglob("page.tsx"):
            rel = page_file.parent.relative_to(frontend_dir)
            parts = rel.parts  # () para la raíz, ('sales', 'orders', '[id]') etc.
            if not parts:
                router_patterns.add("/")
                continue
            normalised = "/".join("{id}" if dynamic_segment_re.match(p) else p for p in parts)
            router_patterns.add(f"/{normalised}")

        # Validar cada entidad registrada
        violations: list[str] = []
        for label, entity in UniversalRegistry._entities.items():
            # Drawer/tab-only: sin [id]/page.tsx real (ver ADR-0022).
            if label in DRAWER_ENTITIES or label in DRAWER_DETAIL_ENTITIES:
                continue
            pattern = entity.detail_url_pattern
            if not pattern:
                violations.append(f"  {label}: detail_url_pattern vacío")
                continue
            if not any(_route_matches(pattern, route) for route in router_patterns):
                sample = sorted(r for r in router_patterns if "{id}" in r)[:6]
                violations.append(
                    f"  {label}: '{pattern}' no coincide con ninguna ruta real.\n"
                    f"    Rutas con [id] disponibles (muestra): {sample}"
                )

        assert not violations, (
            f"T-79 — {len(violations)} entidad(es) con detail_url_pattern sin página real:\n"
            + "\n".join(violations)
        )

    def test_list_url_matches_frontend_routes(self):
        """
        T-103 / ADR-0022: UniversalRegistry.list_url debe coincidir con
        searchableEntityRoutes.ts (fuente de verdad del frontend).

        Excepción — entidad con vista standalone (no modal-on-list):
          - billing.invoice*   → split client-side por is_sale_document
        Budget y payroll ya no son excepciones: sus listas canónicas están en
        searchableEntityRoutes.ts y su detalle se abre como pestaña con `?selected`
        (ADR-0022 / ADR-0152). Se omiten solo de T-79 vía DRAWER_DETAIL_ENTITIES.
        Excepciones en DRAWER_ENTITIES — entidades drawer/tab-only sin list page propia
        (ver ADR-0022). Se omiten de la comparación.

        Para añadir una excepción: documentarla en ADR-0022 y añadir al set.
        """
        from core.registry import UniversalRegistry

        # Excepciones documentadas en ADR-0022 — NO añadir sin actualizar el ADR.
        STANDALONE_EXCEPTIONS: set[str] = {
            "billing.invoice",  # Split client-side por is_sale_document
        }

        backend_dir = Path(settings.BASE_DIR)
        routes_file = backend_dir.parent / "frontend" / "lib" / "searchableEntityRoutes.ts"

        if not routes_file.exists():
            pytest.skip(f"searchableEntityRoutes.ts no encontrado: {routes_file}")

        # Parsear el objeto TypeScript — formato: 'label.key': '/some/path',
        # Líneas de comentario (//) no hacen match porque no tienen el patrón de comillas.
        ts_content = routes_file.read_text(encoding="utf-8")
        entry_re = re.compile(
            r"""['"]([a-z]+\.[a-z]+)['"]\s*:\s*['"]([^'"]+)['"]""",
            re.MULTILINE,
        )
        frontend_routes: dict[str, str] = {
            m.group(1): m.group(2) for m in entry_re.finditer(ts_content)
        }

        assert frontend_routes, (
            "No se pudo parsear searchableEntityRoutes.ts — "
            "verificar que el formato sigue siendo 'label': 'url'."
        )

        violations: list[str] = []
        for label, entity in UniversalRegistry._entities.items():
            if any(label.startswith(exc) for exc in STANDALONE_EXCEPTIONS):
                continue

            # Drawer/tab-only: sin list page propia (ver DRAWER_ENTITIES / ADR-0022).
            if label in DRAWER_ENTITIES:
                continue

            backend_url = entity.list_url
            frontend_url = frontend_routes.get(label)

            if frontend_url is None:
                violations.append(
                    f"  {label}: en UniversalRegistry (list_url='{backend_url}') "
                    f"pero AUSENTE en searchableEntityRoutes.ts.\n"
                    f"    → Agregar la entrada o documentar como excepción standalone en ADR-0022."
                )
            elif backend_url != frontend_url:
                violations.append(
                    f"  {label}: list_url divergente.\n"
                    f"    backend  : '{backend_url}'\n"
                    f"    frontend : '{frontend_url}'\n"
                    f"    → Actualizar el desincronizado y registrar en ADR-0022."
                )

        assert not violations, (
            f"T-103/ADR-0022 — {len(violations)} entidad(es) con list_url divergente "
            f"entre UniversalRegistry y searchableEntityRoutes.ts:\n" + "\n".join(violations)
        )

    # -----------------------------------------------------------------------
    # Serializer Antipattern Invariants (Hallazgo 3 enforcement)
    # -----------------------------------------------------------------------

    def _get_serializer_files(self):
        """Return all serializers.py paths in the project (excludes venv, migrations)."""
        backend_dir = Path(settings.BASE_DIR)
        skip_dirs = {"venv", ".venv", "migrations", "__pycache__", "node_modules"}
        result = []
        for p in backend_dir.rglob("serializers.py"):
            if not any(part in skip_dirs for part in p.parts):
                result.append(p)
        return result

    def _class_direct_methods(self, class_node):
        """Yield FunctionDef nodes that are direct children of a class body."""
        for item in class_node.body:
            if isinstance(item, ast.FunctionDef):
                yield item

    def _is_serializer_class(self, node):
        return isinstance(node, ast.ClassDef) and node.name.endswith("Serializer")

    def test_searchable_entities_have_entity_drawer(self):
        """
        Riel de herramientas (spec 2026-11-27): el buscador universal abre cada resultado con
        `openEntity(label, id)`, así que toda entidad con `in_search=True` debe tener drawer
        registrado en `ENTITY_DRAWERS` (frontend/lib/entity-drawers.tsx). Sin drawer → `in_search=False`.
        """
        from core.registry import UniversalRegistry

        drawers_file = Path(settings.BASE_DIR).parent / "frontend" / "lib" / "entity-drawers.tsx"
        if not drawers_file.exists():
            pytest.skip(f"entity-drawers.tsx no encontrado: {drawers_file}")

        drawer_labels = set(
            re.findall(r"""^\s*["']([a-z_]+\.[a-z_]+)["']\s*:""", drawers_file.read_text(encoding="utf-8"), re.MULTILINE)
        )
        assert drawer_labels, "No se pudo parsear ENTITY_DRAWERS en entity-drawers.tsx"

        missing = sorted(
            label for label, entity in UniversalRegistry._entities.items() if entity.in_search and label not in drawer_labels
        )
        assert not missing, (
            "Entidades buscables sin drawer en ENTITY_DRAWERS (registrar drawer o in_search=False):\n  "
            + "\n  ".join(missing)
        )

    def test_entities_without_drawer_are_not_searchable(self):
        from core.registry import UniversalRegistry

        for label in (
            "accounting.fiscalyear",
            "contacts.partnertransaction",
            "treasury.cardpurchasegroup",
            "treasury.cardpurchaseinstallment",
            "treasury.creditline",
            "treasury.loaninstallment",
        ):
            assert UniversalRegistry.get(label).in_search is False, label

    def test_no_transaction_atomic_in_serializers(self):
        """
        ARCH-RULE-A/B: No serializer class may contain transaction.atomic.

        Architecture contract: atomic transaction boundaries belong exclusively
        in the service layer (services.py). Serializers map validated_data and
        delegate writes to a service — they must not own transaction scope.

        If you need to fix a violation:
          1. Extract the write logic into services.py with @transaction.atomic.
          2. Have the serializer's create()/update() call the service method.
          Reference: docs/90-governance/zero-transaction-in-serializer-policy.md
        """
        ORM_MANAGER_ATTRS = {"objects"}
        ORM_CALL_NAMES = {
            "create", "get", "filter", "all", "update", "delete",
            "update_or_create", "get_or_create", "bulk_create", "bulk_update",
        }
        serializer_files = self._get_serializer_files()
        violations = []

        for path in sorted(serializer_files):
            try:
                tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
            except SyntaxError:
                continue

            for class_node in ast.walk(tree):
                if not self._is_serializer_class(class_node):
                    continue

                for method_node in self._class_direct_methods(class_node):
                    for node in ast.walk(method_node):
                        # Pattern: with transaction.atomic():
                        if isinstance(node, ast.With):
                            for item in node.items:
                                ctx = item.context_expr
                                if (
                                    isinstance(ctx, ast.Call)
                                    and isinstance(ctx.func, ast.Attribute)
                                    and ctx.func.attr == "atomic"
                                    and isinstance(ctx.func.value, ast.Name)
                                    and ctx.func.value.id == "transaction"
                                ):
                                    violations.append(
                                        f"{path}:{node.lineno}: "
                                        f"[RULE-A/B] `with transaction.atomic()` in "
                                        f"{class_node.name}.{method_node.name}()"
                                    )
                        # Pattern: from django.db import transaction (inline)
                        if isinstance(node, ast.ImportFrom):
                            if node.module in ("django.db", "django.db.transaction") and any(
                                a.name == "transaction" for a in node.names
                            ):
                                violations.append(
                                    f"{path}:{node.lineno}: "
                                    f"[RULE-A/B] inline `import transaction` in "
                                    f"{class_node.name}.{method_node.name}()"
                                )

        assert not violations, (
            f"\n{len(violations)} violation(s) of ARCH-RULE-A/B "
            f"(transaction.atomic in serializer):\n"
            + "\n".join(f"  {v}" for v in violations)
            + "\n\nFix: move to services.py with @transaction.atomic. "
            "See docs/90-governance/zero-transaction-in-serializer-policy.md"
        )

    def test_no_direct_orm_in_serializer_create_update(self):
        """
        ARCH-RULE-C: Serializer create() and update() must not contain direct ORM calls.

        Architecture contract: `Model.objects.create/get/filter/...` belongs in
        services.py. Serializer create()/update() must only call a service method
        and return its result.

        If you need to fix a violation:
          1. Move the ORM logic to a service in services.py.
          2. Have the serializer delegate: `return MyService.create_x(validated_data)`.
          Reference: docs/90-governance/zero-transaction-in-serializer-policy.md
        """
        WATCHED_METHODS = {"create", "update"}
        ORM_MANAGER_ATTRS = {"objects"}
        ORM_CALL_NAMES = {
            "create", "get", "filter", "all", "update", "delete",
            "update_or_create", "get_or_create", "bulk_create", "bulk_update",
        }
        serializer_files = self._get_serializer_files()
        violations = []

        for path in sorted(serializer_files):
            try:
                tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
            except SyntaxError:
                continue

            for class_node in ast.walk(tree):
                if not self._is_serializer_class(class_node):
                    continue

                for method_node in self._class_direct_methods(class_node):
                    if method_node.name not in WATCHED_METHODS:
                        continue

                    for node in ast.walk(method_node):
                        if not isinstance(node, ast.Call):
                            continue
                        func = node.func
                        # Pattern: Something.objects.<orm_method>(...)
                        if (
                            isinstance(func, ast.Attribute)
                            and func.attr in ORM_CALL_NAMES
                            and isinstance(func.value, ast.Attribute)
                            and func.value.attr in ORM_MANAGER_ATTRS
                        ):
                            violations.append(
                                f"{path}:{node.lineno}: "
                                f"[RULE-C] Direct ORM call `.objects.{func.attr}()` in "
                                f"{class_node.name}.{method_node.name}()"
                            )

        assert not violations, (
            f"\n{len(violations)} violation(s) of ARCH-RULE-C "
            f"(direct ORM in serializer create/update):\n"
            + "\n".join(f"  {v}" for v in violations)
            + "\n\nFix: move ORM calls to services.py and delegate from the serializer. "
            "See docs/90-governance/zero-transaction-in-serializer-policy.md"
        )

