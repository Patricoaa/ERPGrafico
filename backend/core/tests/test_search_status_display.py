"""El buscador global muestra el estado legible, no el código (`DRAFT`, `POSTED`).

`{status}` imprime el valor guardado; `{get_status_display}` el texto de sus opciones.
Cada plantilla debe usar la que corresponde al campo `status` del modelo (P2-4).
"""

import re

import pytest

from core.registry import UniversalRegistry

TEMPLATES = (
    "short_display_template",
    "display_template",
    "subtitle_template",
    "extra_info_template",
)


def _status_has_choices(model):
    try:
        return bool(model._meta.get_field("status").choices)
    except Exception:
        return None  # sin campo `status` directo: no se evalúa


@pytest.mark.parametrize("label", sorted(UniversalRegistry._entities))
def test_status_templates_use_the_readable_value(label):
    entity = UniversalRegistry._entities[label]
    has_choices = _status_has_choices(entity.model)
    for name in TEMPLATES:
        template = getattr(entity, name)
        if has_choices is True:
            assert not re.search(r"\{status\}", template), (
                f"{label}.{name} muestra el código de estado"
            )
        if has_choices is None:
            assert "get_status_display" not in template and "{status}" not in template, (
                f"{label}.{name}: el modelo no tiene campo `status`; la plantilla saldría vacía"
            )
        if has_choices is False:
            assert "get_status_display" not in template, (
                f"{label}.{name}: `status` no tiene opciones, get_status_display queda vacío"
            )


@pytest.mark.parametrize("label", sorted(UniversalRegistry._entities))
def test_templates_never_print_the_code_of_a_field_with_choices(label):
    """Vale para cualquier campo con opciones, no solo `status`: `{kind}` imprimía `ADVANCE`."""
    entity = UniversalRegistry._entities[label]
    with_choices = {f.name for f in entity.model._meta.get_fields() if getattr(f, "choices", None)}
    for name in TEMPLATES:
        keys = set(re.findall(r"\{(\w+)\}", getattr(entity, name)))
        assert not keys & with_choices, f"{label}.{name} muestra códigos: {keys & with_choices}"


def test_finished_work_order_uses_the_label_of_the_interface():
    from production.models import WorkOrder

    assert WorkOrder.Status.FINISHED.label == WorkOrder.Stage.FINISHED.label == "Finalizada"
