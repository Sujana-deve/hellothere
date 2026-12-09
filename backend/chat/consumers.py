from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from .models import Membership, Message


class ChatConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.user = self.scope["user"]
        self.room_id = self.scope["url_route"]["kwargs"]["room_id"]
        if not self.user.is_authenticated or not await self.is_member():
            await self.close()
            return
        self.group = f"room_{self.room_id}"
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.accept()

    async def disconnect(self, code):
        if hasattr(self, "group"):
            await self.channel_layer.group_discard(self.group, self.channel_name)

    async def receive_json(self, content):
        body = str(content.get("body", "")).strip()
        if not body or len(body) > 2000:
            await self.send_json({"error": "invalid message"})
            return
        message = await self.save(body)
        await self.channel_layer.group_send(self.group, {"type": "chat.message", "message": message})

    async def chat_message(self, event):
        await self.send_json(event["message"])

    @database_sync_to_async
    def is_member(self):
        return Membership.objects.filter(room_id=self.room_id, user=self.user).exists()

    @database_sync_to_async
    def save(self, body):
        m = Message.objects.create(room_id=self.room_id, sender=self.user, body=body)
        return {"id": m.id, "sender": self.user.username, "body": m.body, "created_at": m.created_at.isoformat()}