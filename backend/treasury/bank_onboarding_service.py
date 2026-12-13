"""Alta de un banco junto con sus cuentas corrientes y tarjetas (ADR-0213)."""

from __future__ import annotations

from django.core.exceptions import ValidationError
from django.db import transaction

from .models import Bank, PaymentMethod, TreasuryAccount
from .provisioning_service import TreasuryProvisioningService


class BankOnboardingService:
    @classmethod
    @transaction.atomic
    def onboard(cls, data: dict, *, created_by=None) -> Bank:
        """
        Crea el banco, sus cuentas y sus tarjetas. Todo o nada: si una cuenta no pasa
        validación no queda ni el banco.

        ``data`` es el ``validated_data`` de ``BankOnboardingSerializer``.
        """
        bank = Bank.objects.create(
            name=data["name"],
            code=data.get("code") or None,
            swift_code=data.get("swift_code") or None,
        )
        for item in data.get("accounts", []):
            cls._provision(
                bank,
                item,
                TreasuryAccount.Type.CHECKING,
                tenders=item.get("tenders"),
                usage="both",
                extra={"account_number": item["account_number"]},
                created_by=created_by,
            )
        for item in data.get("cards", []):
            cls._provision(
                bank,
                item,
                TreasuryAccount.Type.CREDIT_CARD,
                tenders=[PaymentMethod.Type.CREDIT_CARD],
                usage="purchases",
                extra={
                    "card_number": item["card_number"],
                    "credit_limit": item.get("credit_limit"),
                },
                created_by=created_by,
            )
        return bank

    @staticmethod
    def _provision(bank, item, account_type, *, tenders, usage, extra, created_by):
        try:
            TreasuryProvisioningService.provision(
                account_data={
                    "name": item["name"],
                    "currency": item["currency"],
                    "account_id": item["account"].id,
                    "account_type": account_type,
                    "bank_id": bank.id,
                    **extra,
                },
                tenders=tenders or None,
                usage=usage,
                created_by=created_by,
            )
        except ValidationError as e:
            # Con varias filas, el mensaje tiene que decir cuál falló.
            raise ValidationError(f"{item['name']}: {' '.join(e.messages)}") from e
