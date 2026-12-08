from django.db import models
from django.utils.translation import gettext_lazy as _

from .abstracts import TimeStampedModel


class DocumentSequence(TimeStampedModel):
    """Último número entregado a cada tipo de documento (`SequenceService`, ADR-0188)."""

    key = models.CharField(_("Clave"), max_length=100, unique=True)
    last_number = models.PositiveBigIntegerField(_("Último número"), default=0)

    def __str__(self):
        return f"{self.key} {self.last_number}"
