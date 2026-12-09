"""
Los apuntes de un asiento que afecta saldos no se crean, cambian ni borran: se anula o se reversa.

Lo hacen cumplir las señales `pre_save` y `pre_delete` de `JournalItem`, que cubren `create`, `save`,
`delete` y el borrado masivo o en cascada. `bulk_create`, `QuerySet.update()`, `TRUNCATE` y el SQL
directo no las disparan: quien los use escribe los apuntes antes de publicar.
"""

from django.core.exceptions import ValidationError
from django.db.models import Q
from django.db.models.signals import pre_delete, pre_save
from django.dispatch import receiver

from .models import JournalEntry, JournalItem

LOCKED_MESSAGE = "El asiento ya está publicado: sus apuntes no cambian. Anúlelo o reviértalo."


def _reject_if_locked(item: JournalItem) -> None:
    """Revisa en la base el asiento de destino y, si el apunte ya existe, el que lo contiene hoy."""
    entries = Q(pk=item.entry_id)
    if item.pk is not None:
        entries |= Q(items__pk=item.pk)
    if JournalEntry.objects.filter(entries, status__in=JournalEntry.balance_affecting_statuses()).exists():
        raise ValidationError(LOCKED_MESSAGE)


@receiver(pre_save, sender=JournalItem)
def _check_before_save(sender, instance, raw=False, **kwargs):
    if not raw:  # loaddata restaura datos tal como estaban
        _reject_if_locked(instance)


@receiver(pre_delete, sender=JournalItem)
def _check_before_delete(sender, instance, **kwargs):
    _reject_if_locked(instance)
