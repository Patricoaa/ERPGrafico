"""Las variantes pasan a llevar su nombre completo en ``name`` (ADR-0238).

Hasta aquí ``name`` repetía el de la plantilla y ``variant_display_name`` quedaba en
«Plantilla (Variante)». Un nombre escrito a mano, en cualquiera de los dos campos, se conserva.
"""

from django.db import migrations

MAX_LENGTH = 255


def forwards(apps, schema_editor):
    Product = apps.get_model("inventory", "Product")
    variants = (
        Product.objects.filter(parent_template__isnull=False)
        .select_related("parent_template")
        .prefetch_related("attribute_values")
    )
    changed = []
    for variant in variants:
        base = variant.parent_template.name
        values = sorted(variant.attribute_values.all(), key=lambda v: (v.attribute_id, v.pk))
        labels = [v.value for v in values]
        automatic = (f"{base} ({', '.join(labels)})" if labels else base)[:MAX_LENGTH]
        display = variant.variant_display_name or ""
        # The old code joined the values in database order.
        generated = {base, f"{base} (Variante)", automatic}
        is_generated = display in generated or (
            display.startswith(f"{base} (")
            and display.endswith(")")
            and sorted(display[len(base) + 2 : -1].split(", ")) == sorted(labels)
        )
        if variant.name not in (base, automatic):
            custom = variant.name
        elif display and not is_generated:
            custom = display
        else:
            custom = None
        name = custom or automatic
        if (variant.name, variant.variant_display_name) != (name, custom):
            variant.name, variant.variant_display_name = name, custom
            changed.append(variant)
    Product.objects.bulk_update(changed, ["name", "variant_display_name"], batch_size=500)


class Migration(migrations.Migration):
    dependencies = [("inventory", "0052_productbarcode")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
