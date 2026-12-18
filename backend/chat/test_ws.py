from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.core.cache import cache
from django.test import TransactionTestCase

from accounts.models import User

from .middleware import TicketAuthMiddleware
from .models import Membership, Message, Room
from .routing import websocket_urlpatterns


class ChatSocketTests(TransactionTestCase):
    def setUp(self):
        cache.clear()
        self.alice = User.objects.create_user("alice", password="Str0ng-pass-99")
        self.bob = User.objects.create_user("bob", password="Str0ng-pass-99")
        self.room = Room.objects.create(name="r")
        Membership.objects.create(room=self.room, user=self.alice)
        self.app = TicketAuthMiddleware(URLRouter(websocket_urlpatterns))

    def ticket_for(self, user):
        ticket = f"t-{user.username}"
        cache.set(f"wsticket:{ticket}", user.id, 30)
        return ticket

    def socket(self, ticket=""):
        return WebsocketCommunicator(self.app, f"/ws/rooms/{self.room.id}/?ticket={ticket}")

    async def test_member_can_send_and_receive(self):
        comm = self.socket(self.ticket_for(self.alice))
        connected, _ = await comm.connect()
        self.assertTrue(connected)
        await comm.send_json_to({"body": "hi"})
        msg = await comm.receive_json_from()
        self.assertEqual(msg["body"], "hi")
        self.assertEqual(msg["sender"], "alice")
        self.assertEqual(await Message.objects.acount(), 1)
        await comm.disconnect()

    async def test_non_member_rejected(self):
        connected, _ = await self.socket(self.ticket_for(self.bob)).connect()
        self.assertFalse(connected)

    async def test_no_ticket_rejected(self):
        connected, _ = await self.socket().connect()
        self.assertFalse(connected)

    async def test_ticket_is_single_use(self):
        ticket = self.ticket_for(self.alice)
        first = self.socket(ticket)
        self.assertTrue((await first.connect())[0])
        await first.disconnect()
        self.assertFalse((await self.socket(ticket).connect())[0])

    async def test_rate_limit(self):
        comm = self.socket(self.ticket_for(self.alice))
        await comm.connect()
        for _ in range(11):
            await comm.send_json_to({"body": "x"})
        replies = [await comm.receive_json_from() for _ in range(11)]
        self.assertEqual(sum("error" in r for r in replies), 1)
        self.assertEqual(await Message.objects.acount(), 10)
        await comm.disconnect()