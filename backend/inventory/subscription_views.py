from django.db import transaction
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from core.api.pagination import StandardResultsSetPagination

from .selectors import SubscriptionSelector
from .subscription_serializers import (
    SubscriptionCancelSerializer,
    SubscriptionSerializer,
    SubscriptionWriteSerializer,
)
from .subscription_service import SubscriptionService


class SubscriptionViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """Contratos recurrentes (ADR-0215). Las escrituras pasan por `SubscriptionService`;
    un contrato no se borra (sus OC lo protegen): se cancela."""

    pagination_class = StandardResultsSetPagination
    serializer_class = SubscriptionSerializer
    action_permissions = {
        "create": "inventory.add_subscription",
        "update": "inventory.change_subscription",
        "partial_update": "inventory.change_subscription",
        "cancel": "inventory.cancel_subscription",
        "pause": "inventory.change_subscription",
        "resume": "inventory.change_subscription",
        "trigger_inspection": "inventory.change_subscription",
    }

    def get_queryset(self):
        return SubscriptionSelector.list_subscriptions(params=self.request.query_params)

    def _respond(self, subscription, code=status.HTTP_200_OK):
        return Response(SubscriptionSerializer(subscription).data, status=code)

    def create(self, request):
        data = SubscriptionWriteSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return self._respond(
            SubscriptionService.create(**data.validated_data), status.HTTP_201_CREATED
        )

    def update(self, request, pk=None):
        data = SubscriptionWriteSerializer(data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        changes = {k: v for k, v in data.validated_data.items() if k in request.data}
        changes.pop("product", None)  # el servicio contratado no cambia: otro contrato
        changes.pop("start_date", None)
        return self._respond(SubscriptionService.update(self.get_object(), **changes))

    def partial_update(self, request, pk=None):
        return self.update(request, pk)

    @action(detail=True, methods=["post"])
    def pause(self, request, pk=None):
        return self._respond(SubscriptionService.pause(self.get_object()))

    @action(detail=True, methods=["post"])
    def resume(self, request, pk=None):
        return self._respond(SubscriptionService.resume(self.get_object()))

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        data = SubscriptionCancelSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return self._respond(SubscriptionService.cancel(self.get_object(), **data.validated_data))

    @action(detail=False, methods=["get"])
    def stats(self, request):
        return Response(SubscriptionSelector.get_stats())

    @action(detail=False, methods=["post"])
    def trigger_inspection(self, request):
        """Encola la generación diaria de OC de contratos (asíncrona)."""
        from purchasing.tasks import generate_subscription_orders

        transaction.on_commit(lambda: generate_subscription_orders.delay())
        return Response({"message": "Inspección de suscripciones encolada (ejecución asíncrona)."})

    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        return Response(SubscriptionSelector.get_full_history(self.get_object()))
