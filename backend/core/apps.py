from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "core"

    def ready(self):
        from django.utils.module_loading import autodiscover_modules

        import core.checks  # noqa: F401  (registra core.E001; ADR-0192)
        import core.signals  # noqa: F401
        from core.entity_bus import register_receivers

        # ADR-0080: tipos documentales y proveedores de relaciones de cada app
        autodiscover_modules("relations")
        # ADR-0169: documentos imprimibles de cada app
        autodiscover_modules("printables")

        register_receivers()

        try:
            from core.models import User
            from core.prefix_registry import EntityPrefix
            from core.registry import SearchableEntity, UniversalRegistry

            UniversalRegistry.register(
                SearchableEntity(
                    model=User,
                    label="core.user",
                    title_singular="Usuario",
                    title_plural="Usuarios",
                    icon="user",
                    search_fields=("first_name", "last_name", "email"),
                    short_display_template=f"{EntityPrefix.USER}-{{id}}",
                    display_template="{first_name} {last_name}",
                    subtitle_template="{email}",
                    extra_info_template="{role}",
                    list_url="/security/users",
                    permission="core.view_user",
                )
            )
            # core.Attachment NO se registra (T-101):
            # - No existe viewset en core/urls.py
            # - No existe /files/page.tsx ni /files/[id]/page.tsx funcional
            # Registrar cuando se implemente el explorador de archivos.
        except Exception as e:
            import logging

            logging.getLogger(__name__).error(
                f"Error registering 'core.user' in UniversalRegistry: {e}"
            )
