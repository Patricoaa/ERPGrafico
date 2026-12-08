"""Django system checks de core (ADR-0192, enmienda ADR-0139 D4)."""

from django.conf import settings
from django.core.checks import Error, register


@register()
def debug_clock_configuration(app_configs, **kwargs):
    """El reloj de depuración nunca debe quedar armado fuera de desarrollo/pruebas."""
    errors = []
    if getattr(settings, "DEBUG_CLOCK_ENABLED", False) and not settings.DEBUG:
        errors.append(
            Error(
                "DEBUG_CLOCK_ENABLED=1 requiere DEBUG=1.",
                hint=(
                    "El reloj de depuración solo debe activarse en desarrollo o pruebas. "
                    "Elimina DEBUG_CLOCK_ENABLED del entorno."
                ),
                id="core.E001",
            )
        )
    return errors
