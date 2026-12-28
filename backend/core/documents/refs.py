"""DocumentRef — referencia común a un documento (ADR-0080, contrato document-relations.md)."""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from django.core.exceptions import FieldDoesNotExist
from django.db import models

from core.registry import UniversalRegistry

from .types import (
    AUTO,
    DEFAULT_AMOUNT_FIELDS,
    DEFAULT_DATE_FIELDS,
    DEFAULT_PARTNER_PATHS,
    DocumentTypeRegistry,
)


def _resolve_path(obj: Any, path: str) -> Any:
    for part in path.split("."):
        obj = getattr(obj, part, None)
        if obj is None:
            return None
    return obj


def _display_id(label: str, obj: models.Model) -> str:
    value = getattr(obj, "display_id", None)
    if value:
        return str(value)
    entity = UniversalRegistry.get(label)
    if entity:
        return UniversalRegistry._render(entity.short_display_template, obj)
    return f"{obj._meta.verbose_name} #{obj.pk}"


def display_id_for(label: str, obj: models.Model) -> str:
    """Identificador visible del registro ("OV-000123", "Contacto #4"), sin consultas extra."""
    return _display_id(label, obj)


def _date(doc_type, obj) -> str | None:
    fields = (doc_type.date_field,) if doc_type.date_field else DEFAULT_DATE_FIELDS
    for name in fields:
        value = getattr(obj, name, None)
        if value:
            return value.isoformat()
    return None


def partner_of(doc_type, obj) -> tuple[str, models.Model] | None:
    """(ruta, contraparte) del documento: cliente, proveedor o contacto."""
    paths = (doc_type.partner_path,) if doc_type.partner_path else DEFAULT_PARTNER_PATHS
    for path in paths:
        partner = _resolve_path(obj, path)
        if isinstance(partner, models.Model):
            return path, partner
    return None


def _partner_name(doc_type, obj) -> str | None:
    found = partner_of(doc_type, obj)
    if found is None:
        return None
    partner = found[1]
    return getattr(partner, "name", None) or str(partner)


# La contraparte y, si no la hay, de qué se trata el registro.
_REFERENCE_PATHS = (
    "counterparty",  # cheque: su contraparte directa antes que la de la venta que paga
    *DEFAULT_PARTNER_PATHS,
    "related_contact",
    "lender",
    "card_account",
    "bank",
    "product",
)


def _is_fk_path(model: type[models.Model], path: str) -> bool:
    for part in path.split("."):
        try:
            field = model._meta.get_field(part)
        except FieldDoesNotExist:
            return False
        if not (field.concrete and field.is_relation and field.related_model):
            return False
        model = field.related_model
    return True


def reference_paths(label: str, model: type[models.Model]) -> list[str]:
    """Rutas de FK de `model` que dan su referencia, en orden de preferencia."""
    declared = DocumentTypeRegistry.get(label).partner_path
    paths = ((declared,) if declared else ()) + _REFERENCE_PATHS
    return [path for path in paths if _is_fk_path(model, path)]


def reference_for(label: str, obj: models.Model) -> str | None:
    """Texto que ayuda a reconocer el registro: el cliente de una OV, el proveedor de una OCS, el
    banco de un crédito o el propio nombre de un contacto o producto.

    Cargar antes `reference_paths`."""
    if any(field.name == "name" for field in obj._meta.concrete_fields):
        return obj.name or None
    for path in reference_paths(label, type(obj)):
        found = _resolve_path(obj, path)
        if found is not None:
            return getattr(found, "name", None) or str(found)
    return None


def _amount(doc_type, obj) -> str | None:
    if doc_type.amount_field is None:
        return None
    fields = DEFAULT_AMOUNT_FIELDS if doc_type.amount_field == AUTO else (doc_type.amount_field,)
    for name in fields:
        value = getattr(obj, name, None)
        if value is not None and not callable(value):
            return str(value)
    return None


def _detail(doc_type, obj) -> str | None:
    if doc_type.detail is None:
        return None
    try:
        return doc_type.detail(obj) or None
    except (AttributeError, TypeError, ValueError):
        return None


def build_ref(
    obj: models.Model, user, label: str | None = None, navigational: bool = False
) -> dict:
    """DocumentRef de `obj`.

    `navigational=True` omite los campos *presentacionales* (`amount`, `detail`,
    `partner_name`), que pueden costar una consulta por fila (p. ej. `effective_total`
    recorre las facturas de la OV, `lines_count` cuenta las líneas). Los serializers que
    emiten un ref para *navegación* en listas (consumido por `DocumentRefLink`, que solo
    usa label/id/display/open, ADR-0086) lo usan para no introducir N+1; el endpoint de
    relaciones y las fichas de detalle conservan el ref completo (valor por defecto).
    """
    label = label or DocumentTypeRegistry.label_for(type(obj))
    doc_type = DocumentTypeRegistry.get(label)
    entity = UniversalRegistry.get(label)
    accessible = bool(user and user.has_perm(DocumentTypeRegistry.view_permission(label)))
    status = getattr(obj, doc_type.status_field, None) if doc_type.status_field else None
    status_display = None
    if status is not None and hasattr(obj, f"get_{doc_type.status_field}_display"):
        status_display = getattr(obj, f"get_{doc_type.status_field}_display")()
    presentational = accessible and not navigational
    return {
        "label": label,
        "id": obj.pk,
        "display_id": _display_id(label, obj),
        "title": entity.title_singular if entity else str(obj._meta.verbose_name),
        "icon": entity.icon if entity else None,
        "domain": DocumentTypeRegistry.domain(label),
        # Sin permiso: se muestra que existe la relación, no su contenido.
        "status": status if accessible else None,
        "status_display": status_display if accessible else None,
        "date": _date(doc_type, obj) if accessible else None,
        "amount": _amount(doc_type, obj) if presentational else None,
        "detail": _detail(doc_type, obj) if presentational else None,
        "partner_name": _partner_name(doc_type, obj) if presentational else None,
        "open": DocumentTypeRegistry.open_ref(label, obj),
        "accessible": accessible,
        "exists": True,
    }


def missing_ref(label: str, pk: Any) -> dict:
    entity = UniversalRegistry.get(label)
    return {
        "label": label,
        "id": pk,
        "display_id": f"#{pk}",
        "title": entity.title_singular if entity else label,
        "icon": entity.icon if entity else None,
        "domain": DocumentTypeRegistry.domain(label),
        "status": None,
        "status_display": None,
        "date": None,
        "amount": None,
        "detail": None,
        "partner_name": None,
        "open": None,
        "accessible": False,
        "exists": False,
    }


def get_document(label: str, pk: Any) -> models.Model | None:
    queryset = DocumentTypeRegistry.queryset_for(label)
    if queryset is None:
        return None
    return queryset.filter(pk=pk).first()


def get_documents(keys: Iterable[tuple[str, Any]]) -> dict[tuple[str, Any], models.Model]:
    """`(label, pk)` → document, one query per label: what a list needs instead of `get_document` per row."""
    wanted: dict[str, set[Any]] = {}
    for label, pk in keys:
        wanted.setdefault(label, set()).add(pk)
    found: dict[tuple[str, Any], models.Model] = {}
    for label, pks in wanted.items():
        queryset = DocumentTypeRegistry.queryset_for(label)
        if queryset is not None:
            found.update({(label, obj.pk): obj for obj in queryset.filter(pk__in=pks)})
    return found


def ref_for(label: str, pk: Any, user, navigational: bool = False) -> dict:
    obj = get_document(label, pk)
    if obj is None:
        return missing_ref(label, pk)
    return build_ref(obj, user, label, navigational=navigational)
