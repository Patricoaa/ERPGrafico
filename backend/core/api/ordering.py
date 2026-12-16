"""
``?ordering=`` de las listas (ADR-0158 §6), con claves calculadas.

Una vista declara ``ordering_fields`` y, para las claves que no son columnas,
``ordering_expressions``
(``{clave: expresión}``). La expresión se anota solo cuando se pide esa clave.
"""

from django.db.models import F, Value
from django.db.models.functions import Coalesce, Concat, LPad, NullIf, Trim
from rest_framework.filters import OrderingFilter


class AnnotatedOrderingFilter(OrderingFilter):
    def filter_queryset(self, request, queryset, view):
        ordering = self.get_ordering(request, queryset, view)
        if not ordering:
            return queryset
        requested = {key.lstrip("-") for key in ordering}
        expressions = getattr(view, "ordering_expressions", {})
        annotations = {name: expr for name, expr in expressions.items() if name in requested}
        if annotations:
            queryset = queryset.annotate(**annotations)
        return queryset.order_by(*ordering)


def natural_number(field: str) -> LPad:
    """Un número guardado como texto, ordenado por valor ("9" antes que "10")."""
    return LPad(F(field), 20, Value("0"))


def person_name(prefix: str = "") -> Coalesce:
    """Nombre visible de un usuario: nombre y apellido, o el ``username`` si no tiene."""
    full_name = Trim(Concat(f"{prefix}first_name", Value(" "), f"{prefix}last_name"))
    return Coalesce(NullIf(full_name, Value("")), F(f"{prefix}username"))


def first_of(*fields: str) -> Coalesce:
    return Coalesce(*(F(f) for f in fields))
