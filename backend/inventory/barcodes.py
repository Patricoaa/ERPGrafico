"""Reglas de los códigos de barras de un producto (ADR-0221).

Un código identifica a un solo producto: no se repite entre productos (sin distinguir
mayúsculas) ni coincide con el SKU o el código interno de otro. Así un escaneo no es ambiguo.
"""

import re

from django.core.exceptions import ValidationError
from django.db.models import Q

from .models import Product, ProductBarcode

# Los documentos internos se escanean como ``ERP<tipo><pk>`` (ADR-0166).
_DOCUMENT_SCAN_RE = re.compile(r"^ERP[A-Z]+\d+$", re.IGNORECASE)
_CODE_MAX = ProductBarcode._meta.get_field("code").max_length
_DESCRIPTION_MAX = ProductBarcode._meta.get_field("description").max_length


def _error(message: str, field: str = "barcodes") -> ValidationError:
    return ValidationError({field: [message]})


def _clean(entries) -> dict[str, tuple[str, str]]:
    """``[{code, description}]`` → ``{code.lower(): (code, description)}``."""
    if not isinstance(entries, list):
        raise _error("Formato de códigos de barras no válido.")
    cleaned: dict[str, tuple[str, str]] = {}
    for entry in entries:
        if not isinstance(entry, dict):
            raise _error("Formato de códigos de barras no válido.")
        code = str(entry.get("code") or "").strip()
        description = str(entry.get("description") or "").strip()
        if not code:
            raise _error("Hay un código de barras vacío.")
        if len(code) > _CODE_MAX:
            raise _error(f"El código «{code}» supera los {_CODE_MAX} caracteres.")
        if len(description) > _DESCRIPTION_MAX:
            raise _error(f"La descripción de «{code}» supera los {_DESCRIPTION_MAX} caracteres.")
        if _DOCUMENT_SCAN_RE.match(code):
            raise _error(f"«{code}» tiene la forma del código de un documento interno.")
        if code.lower() in cleaned:
            raise _error(f"El código «{code}» está repetido.")
        cleaned[code.lower()] = (code, description)
    return cleaned


def _check_free(product: Product, code: str) -> None:
    taken = ProductBarcode.objects.filter(code__iexact=code).exclude(product=product).first()
    owner = taken.product if taken else None
    if owner is None:
        owner = (
            Product.objects.filter(Q(code__iexact=code) | Q(internal_code__iexact=code))
            .exclude(pk=product.pk)
            .first()
        )
    if owner is not None:
        raise _error(f"El código «{code}» ya pertenece a {owner.internal_code} - {owner.name}.")


def _clear_barcodes_cache(product: Product) -> None:
    # La respuesta del alta/edición no debe leer la lista precargada antes de escribir.
    getattr(product, "_prefetched_objects_cache", {}).pop("barcodes", None)


def release_barcodes(product: Product, entries) -> None:
    """Quita de ``product`` los códigos que no están en ``entries``."""
    wanted = _clean(entries)
    removed = [b.pk for b in product.barcodes.all() if b.code.lower() not in wanted]
    if removed:
        ProductBarcode.objects.filter(pk__in=removed).delete()
        _clear_barcodes_cache(product)


def sync_barcodes(product: Product, entries) -> None:
    """Deja en ``product`` exactamente los códigos de ``entries``. ``None`` no toca nada."""
    if entries is None:
        return
    release_barcodes(product, entries)
    wanted = _clean(entries)
    current = {barcode.code.lower(): barcode for barcode in product.barcodes.all()}

    for key, (code, description) in wanted.items():
        barcode = current.get(key)
        if barcode is None:
            _check_free(product, code)
            ProductBarcode.objects.create(product=product, code=code, description=description)
        elif (barcode.code, barcode.description) != (code, description):
            barcode.code, barcode.description = code, description
            barcode.save(update_fields=["code", "description"])
    _clear_barcodes_cache(product)


def check_sku_is_not_a_barcode(product: Product) -> None:
    """El SKU de ``product`` no puede ser el código de barras de otro producto."""
    if not product.code:
        return
    taken = ProductBarcode.objects.filter(code__iexact=product.code).exclude(product=product)
    barcode = taken.select_related("product").first()
    if barcode is not None:
        owner = barcode.product
        raise _error(
            f"«{product.code}» es un código de barras de {owner.internal_code} - {owner.name}.",
            field="code",
        )


def find_product_id_by_code(raw: str) -> int | None:
    """Id del producto activo que responde a ``raw``.

    Busca en los códigos de barras, después en el SKU y después en el código interno.
    """
    term = raw.strip()
    if not term:
        return None
    active = Product.objects.filter(is_active=True)
    for lookup in ("barcodes__code__iexact", "code__iexact", "internal_code__iexact"):
        product_id = active.filter(**{lookup: term}).values_list("pk", flat=True).first()
        if product_id is not None:
            return product_id
    return None
