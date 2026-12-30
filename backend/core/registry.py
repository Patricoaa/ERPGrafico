"""
UniversalRegistry — central catalog of searchable ERP entities.

Each app registers its entities in AppConfig.ready().
The search view calls UniversalRegistry.search() with the authenticated user
so permission filtering happens server-side.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from typing import Any, ClassVar

from django.db import connection as _db_connection
from django.db import models
from django.db.models import Q
from django.utils import timezone

logger = logging.getLogger(__name__)


def _is_postgres() -> bool:
    return _db_connection.vendor == "postgresql"


@dataclass(frozen=True)
class SearchableEntity:
    model: type[models.Model]
    label: str  # dot-notation app label, e.g. 'sales.saleorder'
    title_singular: str  # e.g. 'Orden de Venta'
    title_plural: str  # e.g. 'Ordenes de Venta'
    icon: str  # lucide icon name, e.g. 'receipt-text'
    search_fields: tuple[str, ...]  # ORM field lookups, e.g. ('number', 'customer__name')
    short_display_template: str  # e.g. 'OV-{number}'
    display_template: str  # Python str.format_map template, e.g. 'OV-{number} · {customer.name}'
    list_url: str  # frontend route, e.g. '/ventas/ordenes'
    subtitle_template: str = ""  # e.g. '{customer.email}'
    extra_info_template: str = ""  # e.g. '{status}'
    permission: str | None = None  # Django permission codename, e.g. 'sales.view_saleorder'
    extra_filters: dict[str, Any] = field(default_factory=dict)
    # False = registrada (relaciones, documento origen) pero fuera del buscador universal:
    # el buscador abre resultados con openEntity y la entidad no tiene drawer (spec 2026-11-27).
    in_search: bool = True


class _DotAccessor:
    """Wraps a model instance so that display_template can access related attrs.

    Supports nested model paths ({customer.name}) and flat serializer keys
    ({customer_name}) by decomposing snake_case parts into model relations.
    """

    def __init__(self, instance: models.Model) -> None:
        self._instance = instance

    def __getitem__(self, key: str) -> str:
        obj = self._instance
        for part in key.split("."):
            if obj is None:
                return ""
            obj = getattr(obj, part, None)
            if callable(obj):
                obj = obj()
            if obj is None:
                obj = self._resolve_flat(part)
            if obj is None:
                return ""
        return str(obj) if obj is not None else ""

    def _resolve_flat(self, key: str) -> object:
        """Resolve a flat serializer key (customer_name) against model relations (customer.name)."""
        segments = key.split("_")
        for i in range(len(segments) - 1, 0, -1):
            value = getattr(self._instance, "_".join(segments[:i]), None)
            if value is None:
                continue
            for segment in segments[i:]:
                value = getattr(value, segment, None)
                if value is None:
                    break
            if value is not None:
                if callable(value):
                    value = value()
                return value if value is not None else ""
        return ""


class UniversalRegistry:
    _entities: ClassVar[dict[str, SearchableEntity]] = {}

    @classmethod
    def register(cls, entity: SearchableEntity) -> None:
        if entity.label in cls._entities:
            raise ValueError(f"Entity '{entity.label}' already registered in UniversalRegistry.")
        cls._entities[entity.label] = entity

        # Connect indexing signals
        cls._connect_signals_for_entity(entity)

    @classmethod
    def all_labels(cls) -> list[str]:
        return list(cls._entities.keys())

    @classmethod
    def get(cls, label: str) -> SearchableEntity | None:
        return cls._entities.get(label)

    @classmethod
    def all_entities_serializable(cls) -> list[dict[str, str]]:
        """Returns all registered entities as dicts for the /api/core/entity-config/ endpoint."""
        from core.prefix_registry import EntityPrefix

        prefix_values = {m.value for m in EntityPrefix}
        result = []
        for entity in cls._entities.values():
            prefix = ""
            for template_prefix in sorted(prefix_values, key=len, reverse=True):
                if entity.short_display_template.startswith(
                    template_prefix
                ) or entity.short_display_template.startswith(template_prefix + "-"):
                    prefix = template_prefix
                    break
            result.append(
                {
                    "label": entity.label,
                    "title": entity.title_singular,
                    "prefix": prefix,
                    "shortTemplate": entity.short_display_template,
                    "displayTemplate": entity.display_template,
                    "subtitleTemplate": entity.subtitle_template,
                    "icon": entity.icon,
                    "listUrl": entity.list_url,
                }
            )
        return result

    @classmethod
    def get_for_model(cls, model: type[models.Model]) -> SearchableEntity | None:
        for entity in cls._entities.values():
            if entity.model == model:
                return entity
        return None

    @classmethod
    def search(
        cls,
        query: str,
        *,
        user: Any,
        limit: int = 20,
    ) -> list[dict[str, Any]]:
        """
        Full-text search across all registered entities with prefix detection.
        """
        query = query.strip()
        if not query:
            return []

        logger.debug(f"Search started: query='{query}', user='{user}'")

        # 1. Identify if the query has a canonical prefix (e.g., "OV-", "OCS-")
        # We find the best matching prefix and strip it to search for the core identifier.
        targeted_entities = []
        clean_query = query
        best_prefix_len = 0

        for label, entity in cls._entities.items():
            if not entity.in_search:
                continue
            # Extract constant prefix (e.g., "OV-{number}" -> "OV-")
            m = re.match(r"^([^{]+)\{", entity.short_display_template)
            if not m:
                continue

            raw_prefix = m.group(1)
            # Clean version for flexible matching (e.g., "OV-" -> "OV")
            clean_prefix = re.sub(r"[^a-zA-Z0-9]+$", "", raw_prefix).upper()
            if not clean_prefix:
                continue

            q_upper = query.upper()

            # Match if query starts with the prefix letters (e.g., "NV100" or "OV-100" matches "OV-")
            # We ensure it's a true prefix by checking if it's followed by a non-letter or if it's the whole query.
            if q_upper == clean_prefix or (
                q_upper.startswith(clean_prefix) and not q_upper[len(clean_prefix)].isalpha()
            ):
                # We skip the prefix letters and any common separators in the user's query
                match_len = len(clean_prefix)
                remaining = query[match_len:].lstrip(" -./_:")

                if len(clean_prefix) > best_prefix_len:
                    best_prefix_len = len(clean_prefix)
                    targeted_entities = [label]
                    clean_query = remaining
                elif len(clean_prefix) == best_prefix_len:
                    targeted_entities.append(label)

        # 2. Perform Unified Search using GlobalSearchIndex
        from django.db.models import F

        from core.models import GlobalSearchIndex

        # Filter by allowed entities (Permission check at DB level for performance and correctness)
        allowed_labels = [
            label
            for label, entity in cls._entities.items()
            if entity.in_search and (not entity.permission or user.has_perm(entity.permission))
        ]

        if not cls._entities:
            logger.warning("UniversalRegistry search called but NO entities are registered.")
            return []

        # If user has no permissions for any searchable entity, return empty
        if not allowed_labels:
            logger.info(
                f"User '{user}' has no permissions for any searchable entity. Registered: {list(cls._entities.keys())}"
            )
            return []

        # Prepare Query Term
        q_term = clean_query if targeted_entities else query

        logger.debug(
            f"Search parameters: q_term='{q_term}', targeted={targeted_entities}, allowed={len(allowed_labels)}"
        )

        # Base QuerySet
        qs = GlobalSearchIndex.objects.filter(entity_label__in=allowed_labels)

        # Build Filter — use FTS on PostgreSQL, icontains fallback on SQLite
        q_filter = Q()
        if q_term:
            q_filter |= Q(title__icontains=q_term) | Q(subtitle__icontains=q_term)

            if _is_postgres():
                from django.contrib.postgres.search import SearchQuery

                sq = SearchQuery(q_term, config="spanish", search_type="websearch")
                q_filter |= Q(search_vector=sq)

        # Enhanced RUT logic for the unified index (Search across denormalized display fields)
        if q_term and q_term.isalnum() and len(q_term) >= 3:
            regex_pattern = "[.-]?".join(list(q_term))
            q_filter |= Q(title__iregex=regex_pattern) | Q(subtitle__iregex=regex_pattern)

        # Filter by targeted entities if prefix detected
        if targeted_entities:
            final_targets = [t for t in targeted_entities if t in allowed_labels]
            qs = qs.filter(entity_label__in=final_targets)

        # Apply filter and order
        qs = qs.filter(q_filter)
        if _is_postgres() and q_term:
            from django.contrib.postgres.search import SearchRank

            sq = SearchQuery(q_term, config="spanish", search_type="websearch")
            qs = qs.annotate(rank=SearchRank(F("search_vector"), sq)).order_by(
                "-rank", "-last_updated"
            )
        else:
            qs = qs.order_by("-last_updated")

        # Collect results
        final_results = []
        full_qs = qs[:limit]

        logger.debug(f"Search Queryset: {full_qs.query}")

        for idx in full_qs:
            entity = cls._entities.get(idx.entity_label)
            if not entity:
                continue

            final_results.append(
                {
                    "label": idx.entity_label,
                    "title": entity.title_singular,
                    "title_plural": entity.title_plural,
                    "icon": entity.icon,
                    "id": idx.object_id,
                    "content_type_id": idx.content_type_id,
                    "short_display": idx.title,  # Title in index is already rendered
                    "display": idx.title,
                    "subtitle": idx.subtitle,
                    "extra_info": idx.extra_info,
                }
            )

            if len(final_results) >= limit:
                break

        # Fallback: if no results found and it was a targeted search for just a prefix,
        # show recent items from the index for that entity.
        if (
            not final_results
            and targeted_entities
            and not (clean_query if targeted_entities else query)
        ):
            for idx in GlobalSearchIndex.objects.filter(
                entity_label__in=targeted_entities
            ).order_by("-last_updated")[:limit]:
                entity = cls._entities.get(idx.entity_label)
                if entity and (not entity.permission or user.has_perm(entity.permission)):
                    final_results.append(
                        {
                            "label": idx.entity_label,
                            "title": entity.title_singular,
                            "title_plural": entity.title_plural,
                            "icon": entity.icon,
                            "id": idx.object_id,
                            "content_type_id": idx.content_type_id,
                            "short_display": idx.title,
                            "display": idx.title,
                            "subtitle": idx.subtitle,
                            "extra_info": idx.extra_info,
                        }
                    )
                    if len(final_results) >= limit:
                        break

        return final_results

    @classmethod
    def update_index(cls, instance: models.Model) -> None:
        """Updates the GlobalSearchIndex for the given instance."""
        entity = cls.get_for_model(instance.__class__)
        if not entity:
            return

        from django.contrib.contenttypes.models import ContentType

        from core.models import GlobalSearchIndex

        ct = ContentType.objects.get_for_model(instance.__class__)
        entry = {"content_type": ct, "object_id": str(instance.pk)}
        display = {
            "title": cls._render(entity.display_template, instance),
            "subtitle": cls._render(entity.subtitle_template, instance),
            "extra_info": cls._render(entity.extra_info_template, instance),
            "icon": entity.icon,
            "entity_label": entity.label,
        }
        # One statement for a row already indexed, the common case: a sale saves its order six
        # times. The vector is computed in the same UPDATE from the original model fields,
        # related ones (`__`) included.
        values = {
            **display,
            "last_updated": timezone.now(),
            **cls._search_vector(entity, instance),
        }
        if GlobalSearchIndex.objects.filter(**entry).update(**values):
            return
        # An INSERT cannot read the model's columns: the vector goes in a second statement.
        row = GlobalSearchIndex.objects.create(**entry, **display)
        if "search_vector" in values:
            GlobalSearchIndex.objects.filter(pk=row.pk).update(**values)

    @staticmethod
    def _search_vector(entity: SearchableEntity, instance: models.Model) -> dict:
        """``{"search_vector": <subquery>}``, or nothing: the title still serves `icontains`."""
        from django.db import connection as db_conn

        if not entity.search_fields or db_conn.vendor != "postgresql":
            return {}
        from django.contrib.postgres.search import SearchVector

        try:
            computed = (
                instance.__class__.objects.filter(pk=instance.pk)
                .annotate(computed_vector=SearchVector(*entity.search_fields, config="spanish"))
                .values("computed_vector")[:1]
            )
        except Exception:
            logger.warning("Sin vector de búsqueda para %s", instance.pk, exc_info=True)
            return {}
        return {"search_vector": models.Subquery(computed)}

    @classmethod
    def remove_from_index(cls, instance: models.Model) -> None:
        """Removes the instance from GlobalSearchIndex."""
        from django.contrib.contenttypes.models import ContentType

        from core.models import GlobalSearchIndex

        ct = ContentType.objects.get_for_model(instance.__class__)
        GlobalSearchIndex.objects.filter(content_type=ct, object_id=str(instance.pk)).delete()

    @classmethod
    def _connect_signals_for_entity(cls, entity: SearchableEntity) -> None:
        """Connects indexing signals to a specific entity model."""
        from django.db.models.signals import post_delete, post_save

        def _on_save(sender, instance, **kwargs):
            cls.update_index(instance)

        def _on_delete(sender, instance, **kwargs):
            cls.remove_from_index(instance)

        # weak=False: the receivers are closures with no other reference. With the default weak
        # reference they are garbage-collected and the index silently stops updating (it only
        # survived under DEBUG, which keeps extra references alive).
        post_save.connect(
            _on_save,
            sender=entity.model,
            weak=False,
            dispatch_uid=f"search_index_save_{entity.label}",
        )
        post_delete.connect(
            _on_delete,
            sender=entity.model,
            weak=False,
            dispatch_uid=f"search_index_delete_{entity.label}",
        )

    @staticmethod
    def _render(template: str, instance: models.Model) -> str:
        try:
            return template.format_map(_DotAccessor(instance))
        except Exception:
            return str(instance)
