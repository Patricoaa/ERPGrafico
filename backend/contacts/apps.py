from django.apps import AppConfig


class ContactsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "contacts"

    def ready(self):
        try:
            from core.permissions import PermissionRegistry

            PermissionRegistry.register(
                "contacts",
                [
                    ("view_dashboard_contacts", "Can view contacts dashboard"),
                    ("write_off_contact", "Puede castigar deuda de contacto"),
                    ("post_partnertransaction", "Puede registrar transacción de socio"),
                    ("approve_profitdistributionresolution", "Puede aprobar distribución de utilidades"),
                    ("pay_profitdistributionresolution", "Puede pagar distribución de utilidades"),
                ],
            )
        except ImportError:
            pass

        try:
            from contacts.models import Contact
            from contacts.partner_models import PartnerTransaction, ProfitDistributionResolution
            from core.prefix_registry import EntityPrefix
            from core.registry import SearchableEntity, UniversalRegistry

            UniversalRegistry.register(
                SearchableEntity(
                    model=Contact,
                    label="contacts.contact",
                    title_singular="Contacto",
                    title_plural="Contactos",
                    icon="users",
                    search_fields=("name", "tax_id", "contact_name", "code"),
                    short_display_template=f"{EntityPrefix.CONTACT}-{{id}}",
                    display_template="{name}",
                    subtitle_template="{tax_id} · {email}",
                    extra_info_template="",
                    list_url="/contacts",
                    detail_url_pattern="/contacts?open=contacts.contact:{id}",
                    permission="contacts.view_contact",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=PartnerTransaction,
                    label="contacts.partnertransaction",
                    in_search=False,  # sin drawer: el buscador abre con openEntity
                    title_singular="Transacción de Socio",
                    title_plural="Transacciones de Socios",
                    icon="arrow-left-right",
                    search_fields=("partner__name", "description", "display_id"),
                    short_display_template="{display_id}",
                    display_template="{display_id} · {partner.name}",
                    subtitle_template="{get_transaction_type_display}",
                    extra_info_template="{amount}",
                    list_url="/contacts",
                    detail_url_pattern="/contacts",
                    permission="contacts.view_partnertransaction",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=ProfitDistributionResolution,
                    label="contacts.profitdistributionresolution",
                    title_singular="Distribución de Utilidades",
                    title_plural="Distribuciones de Utilidades",
                    icon="pie-chart",
                    search_fields=("id", "fiscal_year", "acta_number"),
                    short_display_template="{display_id}",
                    display_template="{display_id}",
                    subtitle_template="Año {fiscal_year}",
                    extra_info_template="{status}",
                    list_url="/finances/partners/distributions",
                    detail_url_pattern="/finances/partners/distributions?open=contacts.profitdistributionresolution:{id}",
                    permission="contacts.view_profitdistributionresolution",
                )
            )
        except Exception:
            pass

        # Conectar los signals de contacts
