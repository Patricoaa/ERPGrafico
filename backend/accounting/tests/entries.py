"""Datos de prueba: asientos publicados que cumplen `accounting/integrity.py`."""

from decimal import Decimal

from accounting.models import Account, AccountType, JournalEntry, JournalItem
from accounting.services import JournalEntryService


def _account(code: str, name: str) -> Account:
    return Account.objects.get_or_create(code=code, defaults={"name": name, "account_type": AccountType.ASSET})[0]


def post_balanced(entry: JournalEntry, amount: Decimal = Decimal("1000")) -> JournalEntry:
    """Agrega a un borrador dos apuntes cuadrados, en cuentas propias, y lo publica."""
    JournalItem.objects.create(entry=entry, account=_account("1.9.99.901", "Prueba debe"), debit=amount)
    JournalItem.objects.create(entry=entry, account=_account("1.9.99.902", "Prueba haber"), credit=amount)
    return JournalEntryService.post_entry(entry)
