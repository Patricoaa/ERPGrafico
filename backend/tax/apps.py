from django.apps import AppConfig


class TaxConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "tax"
    verbose_name = "Gestión Tributaria"

    def ready(self):
        import tax.signals  # noqa

        try:
            from core.permissions import PermissionRegistry

            PermissionRegistry.register(
                "tax",
                [
                    ("annul_f29payment", "Puede anular pago de F29"),
                    ("post_f29declaration", "Puede registrar declaración F29"),
                ],
            )
        except ImportError:
            pass

        from core.prefix_registry import EntityPrefix
        from core.registry import SearchableEntity, UniversalRegistry
        from tax.models import TaxPeriod

        UniversalRegistry.register(
            SearchableEntity(
                model=TaxPeriod,
                label="tax.taxperiod",
                title_singular="Período Tributario",
                title_plural="Períodos Tributarios",
                icon="calendar",
                search_fields=("year", "month"),
                short_display_template=f"{EntityPrefix.TAX_PERIOD}-{{month}}-{{year}}",
                display_template="{month}/{year}",
                subtitle_template="{get_status_display}",
                extra_info_template="",
                # TaxPeriod se muestra en AccountingClosuresClientView
                list_url="/accounting/closures",
                permission="tax.view_taxperiod",
            )
        )
