import csv
import io

from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet


class NoDestroyModelMixin:
    """
    Mixin to prevent hard deletion of models via the API.
    Raises a 405 Method Not Allowed error on DELETE requests.
    """

    def destroy(self, request, *args, **kwargs):
        raise MethodNotAllowed("DELETE", detail="La eliminación de este registro no está permitida.")


class EditPolicyMixin:
    """
    Enforces the model's ``edit_policy`` (ADR-0091) on update and destroy.
    ViewSets overriding ``perform_update``/``perform_destroy`` must call super().
    """

    def perform_update(self, serializer):
        from core.edit_policy import assert_editable, changed_fields

        instance = serializer.instance
        assert_editable(instance, changed_fields(instance, serializer.validated_data))
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        from core.edit_policy import get_edit_policy

        policy = get_edit_policy(instance)
        if policy is not None:
            policy.assert_deletable(instance)
        super().perform_destroy(instance)


class BulkImportMixin:
    """
    Mixin to add bulk import functionality from CSV to a ViewSet.
    """

    @action(detail=False, methods=["post"])
    def bulk_import(self, request):
        file = request.FILES.get("file")
        if not file:
            return Response(
                {"error": "No se proporcionó ningún archivo."}, status=status.HTTP_400_BAD_REQUEST
            )

        try:
            decoded_file = file.read().decode("utf-8")
            io_string = io.StringIO(decoded_file)
            reader = csv.DictReader(io_string)

            items_created = 0
            errors = []

            # Get the serializer for this viewset
            serializer_class = self.get_serializer_class()

            for i, row in enumerate(reader):
                serializer = serializer_class(data=row)
                if serializer.is_valid():
                    serializer.save()
                    items_created += 1
                else:
                    errors.append({"row": i + 1, "errors": serializer.errors})

            if errors:
                return Response(
                    {
                        "message": f"Se importaron {items_created} registros con algunos errores.",
                        "errors": errors,
                    },
                    status=status.HTTP_207_MULTI_STATUS,
                )

            return Response(
                {"message": f"Se importaron {items_created} registros exitosamente."},
                status=status.HTTP_201_CREATED,
            )

        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class AuditHistoryMixin:
    """Mixin to add history action to ViewSets"""

    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        instance = self.get_object()
        if not hasattr(instance, "history"):
            return Response(
                {"detail": "History not tracked for this model."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        from .serializers import HistoricalRecordSerializer

        history = instance.history.select_related("history_user")
        serializer = HistoricalRecordSerializer(history, many=True)
        return Response(serializer.data)


class TotalsCalculationMixin:
    """
    Mixin que delega el cálculo de totales a una ``TotalsStrategy`` declarada
    en la clase concreta.

    Cada subclase DEBE declarar:
        totals_strategy: type[TotalsStrategy]  # e.g. GrossFirstTotals

    Si la subclase no declara ``totals_strategy`` (modelos legacy o modelos
    sin campos total_net/total_tax/total), se usa el método legacy
    ``_legacy_recalculate_totals()`` como fallback.

    Expects:
    - a 'lines' reverse relationship.
    - fields: total_net, total_tax, total.
    """

    # Las subclases concretas sobreescriben este atributo.
    # Es OBLIGATORIO declarar una estrategia.
    totals_strategy = None

    def recalculate_totals(self, commit=True):
        """
        Calcula y persiste total_net, total_tax, total.

        Delega a ``self.totals_strategy``, que debe estar declarada en la subclase.
        """
        if self.totals_strategy is None:
            raise NotImplementedError(f"{self.__class__.__name__} debe definir 'totals_strategy'.")

        return self.totals_strategy().compute(self, commit=commit)


class GroupedListMixin:
    """
    `GET <list>/groups/?group_by=<name>&<list filters>` (ADR-0158 §7): the groups of the filtered list,
    each with its count, sums and the params that list its rows. Declare `group_fields`
    (`{name: GroupField}`) and, optionally, `group_aggregates` (`{name: orm_path}`, summed).
    Without `?ordering=`, the groups follow `group_ordering`, else the list's `ordering`: a list
    ordered by its selector (no `OrderingFilter`) declares `group_ordering` (e.g. `["-date"]`).

    It reuses the list's `filter_queryset(get_queryset())`, so the groups always match the rows.
    """

    group_fields: dict = {}
    group_aggregates: dict = {}
    group_ordering: list[str] | None = None

    @action(detail=False, methods=["get"], url_path="groups")
    def groups(self, request, *args, **kwargs):
        from core.services.grouping import list_groups

        queryset = self.filter_queryset(self.get_queryset())
        return Response(list_groups(
            queryset,
            request.query_params.get("group_by"),
            self.group_fields,
            self.group_aggregates,
            request.query_params.get("ordering")
            or ",".join(self.group_ordering or getattr(self, "ordering", None) or []),
        ))


class FacetedListMixin:
    """
    `GET <list>/facets/?fields=<name>,<name>&views=<json>&<list filters>` (ADR-0158 §8): per option of
    each requested filter, the rows it would leave with the other filters applied; per view, its rows. Declare `facet_fields`
    (`{name: FacetField}`; the name is the filter's list param). It reuses `filter_queryset(get_queryset())`,
    so counts match the list.
    """

    facet_fields: dict = {}

    @action(detail=False, methods=["get"], url_path="facets")
    def facets(self, request, *args, **kwargs):
        from core.services.facets import facet_counts, parse_views, view_counts

        names = [n for n in request.query_params.get("fields", "").split(",") if n]
        views = parse_views(request.query_params.get("views"))
        filtered = lambda: self.filter_queryset(self.get_queryset())  # noqa: E731
        return Response({
            "fields": facet_counts(request, names, self.facet_fields, filtered),
            "views": view_counts(request, views, filtered),
        })


class UnionListViewSet(GenericViewSet):
    """
    One list over two document lists (ADR-0158 §7): `list` and `groups/` over a SQL union of the
    `union_sources` (`core.services.union_list.UnionSource`), each filtered, permission-checked and
    serialized by its own list viewset. `union_ordering`: entity `orderBy` key → union column.
    """

    permission_classes = [IsAuthenticated]
    union_sources: list = []
    union_ordering: dict[str, str] = {}
    union_default_ordering: list[str] = ["-date"]
    union_aggregate: str | None = None

    def list(self, request, *args, **kwargs):
        from core.services.union_list import union_page

        paginator, rows = union_page(self.union_sources, request, self, self.union_ordering, self.union_default_ordering)
        if paginator is None:
            return Response({"count": 0, "next": None, "previous": None, "results": []})
        return paginator.get_paginated_response(rows)

    @action(detail=False, methods=["get"], url_path="groups")
    def groups(self, request, *args, **kwargs):
        from core.services.union_list import union_groups

        return Response(union_groups(self.union_sources, request, self, self.union_aggregate))
