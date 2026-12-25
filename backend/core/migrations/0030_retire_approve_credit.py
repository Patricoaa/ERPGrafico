from django.db import migrations

CODE = "sales.approve_credit"


def retire_permission(apps, schema_editor):
    """Aprobar crédito en caja depende de la regla de Aprobaciones (ADR-0108, enmienda).

    Se borra la fila (arrastra sus asignaciones) y se quita de las composiciones
    de rol, porque un código fuera del catálogo invalida el rol al editarlo.
    """
    GroupProfile = apps.get_model("core", "GroupProfile")
    for profile in GroupProfile.objects.all():
        if CODE not in profile.extra_permissions + profile.excluded_permissions:
            continue
        profile.extra_permissions = [code for code in profile.extra_permissions if code != CODE]
        profile.excluded_permissions = [
            code for code in profile.excluded_permissions if code != CODE
        ]
        profile.save(update_fields=["extra_permissions", "excluded_permissions"])

    Permission = apps.get_model("auth", "Permission")
    Permission.objects.filter(content_type__app_label="sales", codename="approve_credit").delete()


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0029_user_nextcloud_account"),
        ("auth", "0012_alter_user_first_name_max_length"),
    ]

    operations = [migrations.RunPython(retire_permission, migrations.RunPython.noop)]
