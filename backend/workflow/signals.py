import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver

from workflow.models import Notification
from workflow.selectors import attach_targets

logger = logging.getLogger(__name__)


@receiver(post_save, sender=Notification)
def push_notification_to_channels(sender, instance, created, **kwargs):
    """
    Pushes a new notification over WebSocket, once its transaction commits: a rolled back
    operation announces nothing, and a push failure never breaks the operation.
    """
    if created:
        transaction.on_commit(lambda: _push(instance))


def _push(notification):
    try:
        attach_targets([notification], notification.user)
        payload = {
            "id": notification.id,
            "title": notification.title,
            "message": notification.message,
            "type": notification.type,
            "notification_type": notification.notification_type,
            "link": notification.link,
            "target": notification.resolved_target or notification.target,
            "data": notification.data,
            "created_at": notification.created_at.isoformat(),
            "read": notification.read,
        }
        async_to_sync(get_channel_layer().group_send)(
            f"notifications_user_{notification.user_id}",
            {"type": "send_notification", "notification": payload},
        )
    except Exception:
        # It stays in the inbox; only the live push is lost.
        logger.exception("No se pudo enviar en vivo la notificación %s", notification.pk)
