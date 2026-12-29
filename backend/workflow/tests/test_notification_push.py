"""Cada notificación nueva llega en vivo a su usuario (`workflow/signals.py`)."""

import pytest
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.db import transaction

from workflow.models import Notification


@pytest.fixture
def user(db):
    return get_user_model().objects.create_user(username="ana", password="x")


@pytest.fixture
def pushed(monkeypatch):
    sent = []

    class Layer:
        async def group_send(self, group, message):
            sent.append((group, message))

    monkeypatch.setattr("workflow.signals.get_channel_layer", Layer)
    return sent


def test_new_notification_is_pushed_once_committed(
    user, pushed, django_capture_on_commit_callbacks
):
    with django_capture_on_commit_callbacks(execute=True):
        notification = Notification.objects.create(user=user, title="Hola", message="Prueba")
        assert pushed == []
    notification.read = True
    with django_capture_on_commit_callbacks(execute=True):
        notification.save()

    [(group, message)] = pushed
    assert group == f"notifications_user_{user.pk}"
    assert message["type"] == "send_notification"
    assert message["notification"]["id"] == notification.pk
    assert message["notification"]["target"] is None


def test_a_rolled_back_operation_pushes_nothing(user, pushed, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        with pytest.raises(RuntimeError), transaction.atomic():
            Notification.objects.create(user=user, title="Hola", message="Prueba")
            raise RuntimeError
    assert pushed == []


def test_a_push_failure_does_not_break_the_operation(
    user, monkeypatch, django_capture_on_commit_callbacks
):
    def broken():
        raise ConnectionError("Redis caído")

    monkeypatch.setattr("workflow.signals.get_channel_layer", broken)
    with django_capture_on_commit_callbacks(execute=True):
        notification = Notification.objects.create(user=user, title="Hola", message="Prueba")
    assert Notification.objects.filter(pk=notification.pk).exists()


def test_payload_travels_through_the_channel_layer(user, django_capture_on_commit_callbacks):
    layer = get_channel_layer()
    async_to_sync(layer.group_add)(f"notifications_user_{user.pk}", "canal-prueba")
    with django_capture_on_commit_callbacks(execute=True):
        Notification.objects.create(user=user, title="Hola", message="Prueba", data={"a": 1})
    message = async_to_sync(layer.receive)("canal-prueba")
    assert message["notification"]["title"] == "Hola"
