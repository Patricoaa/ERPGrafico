"""Ayudas de prueba para sesiones POS con modo de caja por dispositivo."""

import itertools

from treasury.models import POSSession


def grant_cash_permission(user) -> None:
    """Da a ``user`` el permiso que exige operar la caja (ADR-0189) y limpia su caché de permisos."""
    from django.contrib.auth.models import Permission

    user.user_permissions.add(*Permission.objects.filter(
        content_type__app_label="treasury", codename="add_treasurymovement"
    ))
    for attr in ("_perm_cache", "_user_perm_cache", "_group_perm_cache"):
        user.__dict__.pop(attr, None)


def make_pos_session(user, mode: str = "SINGLE", **extra) -> POSSession:
    """Sesión abierta por ``user`` que la opera en el modo de caja indicado (con el permiso de operar)."""
    grant_cash_permission(user)
    session = POSSession.objects.create(user=user, **extra)
    session.set_device_mode(user, mode)
    return session


_provider_seq = itertools.count(1)


def make_terminal_provider(name: str | None = None, provider_type: str = "TUU"):
    """Proveedor de terminal con contacto y cuentas únicos (sin colisiones por nombre)."""
    from accounting.models import Account, AccountType
    from contacts.models import Contact
    from treasury.models import PaymentTerminalProvider

    n = next(_provider_seq)
    name = name or f"TUU {n}"
    supplier = Contact.objects.create(name=f"Proveedor {name}", tax_id=f"77.{n:03d}.000-0")

    def acct(code, kind):
        return Account.objects.create(name=f"{name} {code}", code=code, account_type=kind)

    return PaymentTerminalProvider.objects.create(
        name=name,
        provider_type=provider_type,
        supplier=supplier,
        receivable_account=acct(f"1.1.8{n:03d}.01", AccountType.ASSET),
        commission_expense_account=acct(f"5.1.8{n:03d}.01", AccountType.EXPENSE),
        commission_iva_account=acct(f"1.1.8{n:03d}.02", AccountType.ASSET),
    )


def grant_pos_operation(user):
    """Permiso para operar la caja por la API (ADR-0189). Devuelve el mismo usuario."""
    from django.contrib.auth.models import Permission

    user.user_permissions.add(
        Permission.objects.get(content_type__app_label="treasury", codename="add_treasurymovement")
    )
    return user
