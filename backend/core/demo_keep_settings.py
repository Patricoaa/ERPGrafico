"""Lo que `setup_demo_data --purge --keep-settings` conserva: empresa, documentos e integraciones.

Se guarda en memoria antes de vaciar la base. Los secretos viajan cifrados, tal como están en la
base; nunca se descifran ni se escriben en la salida.
"""

from dataclasses import dataclass

from django.db import models

from accounting.models import RCVApiKey, RCVSettings
from contacts.models import Contact
from core.models import CompanySettings, DocumentSettings, NextcloudSettings
from treasury.models import PaymentTerminalProvider

# Configuración sin claves foráneas: se vuelve a insertar tal cual.
STANDALONE_MODELS = (DocumentSettings, NextcloudSettings, RCVSettings, RCVApiKey)

COMPANY_CONTACT_FIELDS = ("name", "tax_id", "contact_name", "email", "phone", "address")


def _insert_copy(instance: models.Model) -> None:
    """Inserta la fila de nuevo; la secuencia asigna el id para no chocar con altas posteriores."""
    instance.pk = None
    instance._state.adding = True
    instance.save()


@dataclass
class KeptSettings:
    standalone: list[models.Model]
    company: CompanySettings | None
    company_contact: dict[str, str] | None
    # (nombre, tipo, gateway_config): la fila no se conserva porque depende del plan de cuentas.
    gateways: list[tuple[str, str, dict]]

    @classmethod
    def capture(cls) -> "KeptSettings":
        company = CompanySettings.objects.select_related("contact").order_by("pk").first()
        contact = company.contact if company else None
        return cls(
            standalone=[row for model in STANDALONE_MODELS for row in model.objects.order_by("pk")],
            company=company,
            company_contact=(
                {field: getattr(contact, field) for field in COMPANY_CONTACT_FIELDS}
                if contact
                else None
            ),
            gateways=[
                (provider.name, provider.provider_type, provider.gateway_config)
                for provider in PaymentTerminalProvider.objects.order_by("pk")
                if provider.gateway_config
            ],
        )

    def without_kept_files(self, found_files: list) -> list:
        """Quita el logo de los archivos a borrar."""
        logo = self.company.logo.name if self.company and self.company.logo else None
        return [
            (label, storage, [path for path in paths if path != logo])
            for label, storage, paths in found_files
        ]

    def restore_settings(self) -> None:
        """Se llama en la misma transacción que vacía la base: si falla, no se borró nada."""
        for row in self.standalone:
            _insert_copy(row)
        if self.company:
            # CompanySettings.save() copia los datos del contacto vinculado.
            self.company.contact = (
                Contact.objects.create(**self.company_contact) if self.company_contact else None
            )
            _insert_copy(self.company)

    def restore_gateways(self) -> list[str]:
        """Devuelve las credenciales a los proveedores sembrados. Retorna los que ya no existen."""
        missing = []
        used: set[int] = set()
        # Primero por nombre; el tipo solo decide si el proveedor se había renombrado.
        pending = []
        for name, provider_type, config in self.gateways:
            provider = PaymentTerminalProvider.objects.filter(
                name=name, provider_type=provider_type
            ).first()
            if provider:
                used.add(provider.pk)
                self._set_gateway(provider, config)
            else:
                pending.append((name, provider_type, config))
        for name, provider_type, config in pending:
            provider = (
                PaymentTerminalProvider.objects.filter(provider_type=provider_type)
                .exclude(pk__in=used)
                .first()
            )
            if provider:
                used.add(provider.pk)
                self._set_gateway(provider, config)
            else:
                missing.append(name)
        return missing

    @staticmethod
    def _set_gateway(provider: PaymentTerminalProvider, config: dict) -> None:
        provider.gateway_config = config
        provider.save(update_fields=["gateway_config", "updated_at"])
