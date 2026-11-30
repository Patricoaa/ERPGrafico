"""ADR-0168: las notificaciones abren un registro (`data["target"] = {label, id}`), no una URL.

Pasa a `target` los enlaces a documentos que emitía el backend y vacía `link`. `link` queda solo para
destinos que no son documentos (`/sales/pos?draftId=`, `/settings/jobs`, `/credits/portfolio?search=`).
"""

import re

from django.db import migrations

OPEN = re.compile(r"[?&]open=([a-z_]+\.[a-z_]+):(\d+)")
LEGACY = [
    (re.compile(r"^/production/orders/(\d+)$"), "production.workorder"),
    (re.compile(r"^/inventory/products\?.*\bid=(\d+)"), "inventory.product"),
]
DEAD = re.compile(r"^/(workflow/tasks|d)/")


def _target(link: str) -> dict | None:
    match = OPEN.search(link)
    if match:
        return {"label": match.group(1), "id": int(match.group(2))}
    for pattern, label in LEGACY:
        match = pattern.search(link)
        if match:
            return {"label": label, "id": int(match.group(1))}
    match = re.match(r"^/d/([a-z_]+\.[a-z_]+)/(\d+)", link)
    if match:
        return {"label": match.group(1), "id": int(match.group(2))}
    return None


def forwards(apps, schema_editor):
    Notification = apps.get_model("workflow", "Notification")
    changed = []
    seen = set()
    for notification in Notification.objects.exclude(link="").iterator(chunk_size=500):
        data = dict(notification.data or {})
        target = _target(notification.link)
        if target is None and not DEAD.match(notification.link):
            continue
        if target and "target" not in data:
            data["target"] = target
        notification.data = data
        notification.link = ""
        changed.append(notification)
        seen.add(notification.pk)
    # Comentarios (ADR-0111): ya guardaban el registro en `data.label` / `data.id`.
    for notification in Notification.objects.filter(data__has_key="comment_id").iterator(chunk_size=500):
        data = dict(notification.data or {})
        if notification.pk in seen or "target" in data or not isinstance(data.get("id"), int):
            continue
        data["target"] = {"label": data.get("label"), "id": data["id"]}
        notification.data = data
        changed.append(notification)
    Notification.objects.bulk_update(changed, ["data", "link"], batch_size=500)


class Migration(migrations.Migration):
    dependencies = [("workflow", "0019_comment_threads_mentions")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
