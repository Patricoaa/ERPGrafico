from django.apps import AppConfig


class PurchasingConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "purchasing"

    def ready(self):
        try:
            from core.permissions import PermissionRegistry

            PermissionRegistry.register(
                "purchasing",
                [
                    ("view_dashboard_purchasing", "Can view purchasing dashboard"),
                    ("confirm_purchaseorder", "Puede confirmar orden de compra"),
                    ("cancel_purchaseorder", "Puede cancelar orden de compra"),
                    ("annul_purchaseorder", "Puede anular orden de compra"),
                    ("annul_purchasereceipt", "Puede anular recepción de compra"),
                    ("annul_purchasereturn", "Puede anular devolución de compra"),
                    ("receive_purchaseorder", "Puede recepcionar orden de compra"),
                ],
            )
        except ImportError:
            pass

        try:
            from core.prefix_registry import EntityPrefix
            from core.registry import SearchableEntity, UniversalRegistry
            from purchasing.models import PurchaseOrder, PurchaseReceipt, PurchaseReturn

            UniversalRegistry.register(
                SearchableEntity(
                    model=PurchaseOrder,
                    label="purchasing.purchaseorder",
                    title_singular="Orden de Compra",
                    title_plural="Ordenes de Compra",
                    icon="shopping-cart",
                    search_fields=("number", "supplier__name", "supplier__tax_id"),
                    short_display_template=f"{EntityPrefix.PURCHASE_ORDER}-{{number}}",
                    display_template=f"{EntityPrefix.PURCHASE_ORDER}-{{number}}",
                    subtitle_template="{supplier_name}",
                    extra_info_template="{total}",
                    list_url="/purchasing/dtes/orders",
                    detail_url_pattern="/purchasing/dtes/orders?open=purchasing.purchaseorder:{id}",
                    permission="purchasing.view_purchaseorder",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=PurchaseReturn,
                    label="purchasing.purchasereturn",
                    title_singular="Devolución de Compra",
                    title_plural="Devoluciones de Compra",
                    icon="rotate-3d",
                    search_fields=("id", "purchase_order__number"),
                    short_display_template=f"{EntityPrefix.PURCHASE_RETURN}-{{number}}",
                    display_template=f"{EntityPrefix.PURCHASE_RETURN}-{{number}} · {{purchase_order.number}}",
                    subtitle_template="{supplier_name}",
                    extra_info_template="{status}",
                    list_url="/purchasing/dtes/fulfillment",  # ADR-0090
                    detail_url_pattern="/purchasing/dtes/fulfillment?open=purchasing.purchasereturn:{id}",
                    permission="purchasing.view_purchasereturn",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=PurchaseReceipt,
                    label="purchasing.purchasereceipt",
                    title_singular="Recepción de Compra",
                    title_plural="Recepciones de Compra",
                    icon="file-check",
                    search_fields=(
                        "number",
                        "purchase_order__number",
                        "purchase_order__supplier__name",
                    ),
                    short_display_template=f"{EntityPrefix.PURCHASE_RECEIPT}-{{number}}",
                    display_template=f"{EntityPrefix.PURCHASE_RECEIPT}-{{number}} · {{purchase_order.number}}",
                    subtitle_template="{supplier_name}",
                    extra_info_template="{status}",
                    list_url="/purchasing/dtes/fulfillment",  # ADR-0090
                    detail_url_pattern="/purchasing/dtes/fulfillment?open=purchasing.purchasereceipt:{id}",
                    permission="purchasing.view_purchasereceipt",
                )
            )
        except Exception:
            pass
