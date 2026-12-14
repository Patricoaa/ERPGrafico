from django.utils import timezone
from rest_framework import serializers

from contacts.models import Contact

from .models import Product, Subscription
from .subscription_service import SubscriptionService


class SubscriptionSerializer(serializers.ModelSerializer):
    """Contrato recurrente para la lista y la ficha (ADR-0215): todo sale del contrato."""

    product_name = serializers.CharField(source="product.name", read_only=True)
    product_code = serializers.CharField(source="product.code", read_only=True)
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    supplier_id = serializers.IntegerField(source="supplier.id", read_only=True)
    recurrence_display = serializers.CharField(
        source="get_recurrence_period_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    next_order_date = serializers.SerializerMethodField()

    class Meta:
        model = Subscription
        fields = [
            "id",
            "direction",
            "product",
            "product_name",
            "product_code",
            "supplier",
            "supplier_name",
            "supplier_id",
            "start_date",
            "end_date",
            "next_period_date",
            "next_order_date",
            "amount",
            "is_variable_amount",
            "currency",
            "status",
            "status_display",
            "recurrence_period",
            "recurrence_display",
            "payment_day_type",
            "payment_day",
            "payment_interval_days",
            "renewal_notice_days",
            "default_invoice_type",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_next_order_date(self, obj: Subscription):
        return SubscriptionService.next_order_date(obj, timezone.localdate())


class SubscriptionWriteSerializer(serializers.Serializer):
    """Entrada del alta y la edición; las reglas las valida `SubscriptionService`."""

    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    supplier = serializers.PrimaryKeyRelatedField(queryset=Contact.objects.all())
    start_date = serializers.DateField()
    end_date = serializers.DateField(required=False, allow_null=True)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    is_variable_amount = serializers.BooleanField(required=False, default=False)
    currency = serializers.CharField(required=False, default="CLP", max_length=10)
    recurrence_period = serializers.ChoiceField(choices=Subscription.RecurrencePeriod.choices)
    payment_day_type = serializers.ChoiceField(
        choices=Subscription.PaymentDayType.choices, required=False, allow_null=True
    )
    payment_day = serializers.IntegerField(
        required=False, allow_null=True, min_value=1, max_value=31
    )
    payment_interval_days = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    renewal_notice_days = serializers.IntegerField(required=False, default=30, min_value=0)
    default_invoice_type = serializers.ChoiceField(
        choices=Subscription.DefaultInvoiceType.choices, required=False, allow_null=True
    )
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class SubscriptionCancelSerializer(serializers.Serializer):
    at_period_end = serializers.BooleanField(required=False, default=False)
