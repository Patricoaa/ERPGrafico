"""Cada `search_fields` del buscador global resuelve a una columna del modelo.

Un campo inexistente (una propiedad, p. ej.) solo fallaba en PostgreSQL y en silencio: un
aviso «Sin vector de búsqueda» por cada fila guardada.
"""

import pytest

from core.registry import UniversalRegistry


@pytest.mark.parametrize("label", sorted(UniversalRegistry._entities))
def test_search_fields_resolve(label):
    entity = UniversalRegistry._entities[label]
    for field in entity.search_fields:
        # filter() resuelve el nombre al construir la consulta; no toca la base.
        entity.model.objects.filter(**{f"{field}__isnull": False})
