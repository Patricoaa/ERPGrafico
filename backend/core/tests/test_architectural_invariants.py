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
#   no tienen `list_url` propio en el frontend. Se omiten de T-103.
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


@pytest.mark.django_db
class TestArchitecturalInvariants:
    def get_backend_python_files(self):
        backend_dir = settings.BASE_DIR
        py_files = []
        for root, _dirs, files in os.walk(backend_dir):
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
                                if lines_of_code > 20 and not f"{filepath}:{node.name}".endswith(
                                    VIEW_DEBT_WHITELIST
                                ):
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

    def test_list_url_matches_frontend_routes(self):
        """
        T-103 / ADR-0022: UniversalRegistry.list_url coincide con el `listUrl` del registro de entidades
        del frontend (`lib/entity-registry.ts`), que es la página de fondo de `?open` (ADR-0168).

        Excepciones: `billing.invoice` (lista por lado: ventas / compras) y DRAWER_ENTITIES (sin lista
        propia). Para añadir una, documentarla en ADR-0022.
        """
        from core.registry import UniversalRegistry

        STANDALONE_EXCEPTIONS: set[str] = {
            "billing.invoice",  # Split client-side por is_sale_document
        }

        registry_file = Path(settings.BASE_DIR).parent / "frontend" / "lib" / "entity-registry.ts"
        if not registry_file.exists():
            pytest.skip(f"entity-registry.ts no encontrado: {registry_file}")

        text = registry_file.read_text(encoding="utf-8")
        frontend_routes: dict[str, str] = {}
        for block in re.finditer(
            r"^  '([a-z_]+\.[a-z_]+)': \{(.*?)^  \},", text, re.MULTILINE | re.DOTALL
        ):
            url = re.search(r"listUrl: '([^']*)'", block.group(2))
            if url:
                frontend_routes[block.group(1)] = url.group(1)
        assert frontend_routes, (
            "No se pudo parsear entity-registry.ts (formato `'label': { … listUrl: '…' }`)."
        )

        violations: list[str] = []
        for label, entity in UniversalRegistry._entities.items():
            if label in STANDALONE_EXCEPTIONS or label in DRAWER_ENTITIES:
                continue
            frontend_url = frontend_routes.get(label)
            if frontend_url is None:
                violations.append(
                    f"  {label}: list_url='{entity.list_url}' sin listUrl en entity-registry.ts"
                )
            elif entity.list_url != frontend_url:
                violations.append(
                    f"  {label}: backend '{entity.list_url}' ≠ frontend '{frontend_url}'"
                )

        assert not violations, (
            f"T-103/ADR-0022 — {len(violations)} entidad(es) con list_url divergente "
            "entre UniversalRegistry y entity-registry.ts:\n" + "\n".join(violations)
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
            re.findall(
                r"""^\s*["']([a-z_]+\.[a-z_]+)["']\s*:""",
                drawers_file.read_text(encoding="utf-8"),
                re.MULTILINE,
            )
        )
        assert drawer_labels, "No se pudo parsear ENTITY_DRAWERS en entity-drawers.tsx"

        missing = sorted(
            label
            for label, entity in UniversalRegistry._entities.items()
            if entity.in_search and label not in drawer_labels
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
            "create",
            "get",
            "filter",
            "all",
            "update",
            "delete",
            "update_or_create",
            "get_or_create",
            "bulk_create",
            "bulk_update",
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
            "create",
            "get",
            "filter",
            "all",
            "update",
            "delete",
            "update_or_create",
            "get_or_create",
            "bulk_create",
            "bulk_update",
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


def test_naive_datetime_is_an_error_in_tests():
    """G47 (ADR-0190): pytest.ini convierte la advertencia de fecha sin zona en error."""
    from datetime import datetime

    from django.db import models

    with pytest.raises(RuntimeWarning, match="naive datetime"):
        models.DateTimeField().get_prep_value(datetime(2026, 1, 1))
