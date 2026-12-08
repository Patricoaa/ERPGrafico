"""
EntityBusConsumer — single multiplexed WebSocket for query-invalidation events.

See docs/20-contracts/realtime-channels.md §"Entity Bus" and
docs/10-architecture/adr/0026-entity-bus-realtime-invalidation.md.

Wire protocol (client → server):
    {"op": "subscribe",   "topic": "<app>.<model>" | "<app>.<model>.<id>" | "<app>.<model>.<id>.comments"}
    {"op": "unsubscribe", "topic": "..."}

Wire protocol (server → client):
    {
      "event": "entity.changed",
      "app": "...", "model": "...", "id": ..., "op": "created|updated|deleted",
      "actor_id": ... | null, "ts": "..."
    }
    {"event": "comments.changed", "app", "model", "id", "actor_id", "ts"}  (ADR-0111)

The user-scoped group `entity.user.<id>` is joined automatically on connect,
so a feature does NOT need to subscribe to it explicitly to get cross-tab sync.
"""

import json
import re

from asgiref.sync import sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

# Matches `<app>.<model>`, `<app>.<model>.<int_id>` or `<app>.<model>.<int_id>.comments`
# (comment threads of one record, ADR-0111) with lowercase identifiers.
_TOPIC_RE = re.compile(r"^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*(\.[0-9]+(\.comments)?)?$")
_COMMENTS_SUFFIX = ".comments"


def _required_permissions(topic: str) -> tuple[str, ...]:
    """Permisos de los que basta uno para suscribirse. Bloqueante: consulta la entidad comentada."""
    from core.documents.types import DocumentTypeRegistry

    app, model = topic.split(".")[:2]
    label = f"{app}.{model}"
    if not topic.endswith(_COMMENTS_SUFFIX):
        # El tópico sigue a la API: `view_<model>` más los permisos de operador (ADR-0191).
        return (f"{app}.view_{model}", *DocumentTypeRegistry.get(label).operator_permissions)
    # Comment visibility is inherited from the commented entity (ADR-0111), which may
    # itself inherit from a parent (see DocumentTypeRegistry.comment_view_permission).
    pk = int(topic.split(".")[2])
    target_model = DocumentTypeRegistry.model_for(label)
    obj = target_model._default_manager.filter(pk=pk).first() if target_model else None
    return (DocumentTypeRegistry.comment_view_permission(label, obj),)


class EntityBusConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if user is None or user.is_anonymous:
            await self.close(code=4001)
            return

        self.user_id = user.id
        self.user_group = f"entity.user.{self.user_id}"
        self.subscriptions: set[str] = set()

        await self.channel_layer.group_add(self.user_group, self.channel_name)
        await self.accept()

    async def disconnect(self, code):
        if hasattr(self, "user_group"):
            await self.channel_layer.group_discard(self.user_group, self.channel_name)
        for topic in list(getattr(self, "subscriptions", set())):
            await self.channel_layer.group_discard(f"entity.{topic}", self.channel_name)

    async def receive_json(self, content, **kwargs):
        op = content.get("op")
        topic = content.get("topic")

        if op not in ("subscribe", "unsubscribe") or not isinstance(topic, str):
            await self._send_error("invalid_command", "Expected {op, topic}.")
            return

        if not _TOPIC_RE.match(topic):
            await self._send_error("invalid_topic", f"Topic '{topic}' is malformed.")
            return

        group = f"entity.{topic}"
        if op == "subscribe":
            # Require view permission for the subscribed model.
            # Topic format: <app>.<model>, <app>.<model>.<id> or <app>.<model>.<id>.comments
            required = await sync_to_async(_required_permissions)(topic)
            user = self.scope["user"]
            has_perm = await sync_to_async(lambda: any(user.has_perm(perm) for perm in required))()
            if not has_perm:
                await self.send_json(
                    {"event": "error", "code": "forbidden", "topic": topic}
                )
                return

            if topic not in self.subscriptions:
                await self.channel_layer.group_add(group, self.channel_name)
                self.subscriptions.add(topic)
            await self.send_json({"event": "subscribed", "topic": topic})
        else:
            if topic in self.subscriptions:
                await self.channel_layer.group_discard(group, self.channel_name)
                self.subscriptions.discard(topic)
            await self.send_json({"event": "unsubscribed", "topic": topic})

    async def entity_changed(self, event):
        """Receives the `{type: 'entity.changed', payload: {...}}` group message."""
        await self.send_json(event["payload"])

    async def _send_error(self, code: str, detail: str) -> None:
        await self.send_json({"event": "error", "code": code, "detail": detail})

    @classmethod
    async def decode_json(cls, text_data):
        return json.loads(text_data)

    @classmethod
    async def encode_json(cls, content):
        return json.dumps(content)
