from django.apps import AppConfig


class SalesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "sales"

    def ready(self):
        try:
            from core.permissions import PermissionRegistry

            PermissionRegistry.register(
                "sales",
                [
                    ("view_dashboard_sales", "Can view sales dashboard"),
                    ("approve_large_orders", "Can approve large orders"),
                    ("override_credit_limit", "Can override credit limit"),
                    ("approve_credit", "Puede aprobar crédito directo en caja"),
                    ("confirm_saleorder", "Puede confirmar orden de venta"),
                    ("cancel_saleorder", "Puede cancelar orden de venta"),
                    ("annul_saleorder", "Puede anular orden de venta"),
                    ("write_off_saleorder", "Puede castigar orden de venta"),
                    ("annul_saledelivery", "Puede anular guía de despacho"),
                    ("annul_salereturn", "Puede anular devolución de venta"),
                    ("dispatch_saleorder", "Puede despachar orden de venta"),
                ],
            )
        except ImportError:
            pass

        # Import signals (side-effect import: registers DraftCart WS broadcast receivers).
        # Do NOT remove: ruff F401 is silenced on purpose.
        import sales.signals  # noqa: F401

        try:
            from core.prefix_registry import EntityPrefix
            from core.registry import SearchableEntity, UniversalRegistry
            from sales.models import SaleDelivery, SaleOrder, SaleReturn

            UniversalRegistry.register(
                SearchableEntity(
                    model=SaleOrder,
                    label="sales.saleorder",
                    title_singular="Orden de Venta",
                    title_plural="Ordenes de Venta",
                    icon="receipt-text",
                    search_fields=("number", "customer__name", "customer__tax_id"),
                    short_display_template=f"{EntityPrefix.SALE_ORDER}-{{number}}",
                    display_template=f"{EntityPrefix.SALE_ORDER}-{{number}}",
                    subtitle_template="{customer_name}",
                    extra_info_template="{total}",
                    list_url="/sales/dtes/orders",
                    detail_url_pattern="/sales/dtes/orders?open=sales.saleorder:{id}",
                    permission="sales.view_saleorder",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=SaleDelivery,
                    label="sales.saledelivery",
                    title_singular="Guía de Despacho",
                    title_plural="Guías de Despacho",
                    icon="truck",
                    search_fields=("number", "sale_order__customer__name"),
                    short_display_template=f"{EntityPrefix.SALE_DELIVERY}-{{number}}",
                    display_template=f"{EntityPrefix.SALE_DELIVERY}-{{number}}",
                    subtitle_template="{customer_name}",
                    extra_info_template="{status}",
                    list_url="/sales/dtes/fulfillment",  # ADR-0090
                    detail_url_pattern="/sales/dtes/fulfillment?open=sales.saledelivery:{id}",
                    permission="sales.view_saledelivery",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=SaleReturn,
                    label="sales.salereturn",
                    title_singular="Devolución",
                    title_plural="Devoluciones",
                    icon="undo-2",
                    search_fields=("number", "sale_order__customer__name"),
                    short_display_template=f"{EntityPrefix.SALE_RETURN}-{{number}}",
                    display_template=f"{EntityPrefix.SALE_RETURN}-{{number}}",
                    subtitle_template="{sale_order.customer.name} · {sale_order.customer.tax_id}",
                    extra_info_template="{status}",
                    list_url="/sales/dtes/fulfillment",  # ADR-0090
                    detail_url_pattern="/sales/dtes/fulfillment?open=sales.salereturn:{id}",
                    permission="sales.view_salereturn",
                )
            )
        except Exception as e:
            import logging

            logging.getLogger(__name__).error(
                f"Error registering search entities in 'sales' app: {e}"
            )
