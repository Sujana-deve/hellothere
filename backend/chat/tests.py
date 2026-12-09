from rest_framework.test import APITestCase

from accounts.models import User

from .models import Membership, Message, Room


class ChatTests(APITestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", password="Str0ng-pass-99")
        self.bob = User.objects.create_user("bob", password="Str0ng-pass-99")

    def test_rooms_require_login(self):
        self.assertEqual(self.client.get("/api/rooms/").status_code, 401)

    def test_create_room_makes_creator_member(self):
        self.client.force_authenticate(self.alice)
        res = self.client.post("/api/rooms/", {"name": "general"})
        self.assertEqual(res.status_code, 201)
        self.assertTrue(Membership.objects.filter(room_id=res.data["id"], user=self.alice).exists())

    def test_non_member_cannot_read_history(self):
        room = Room.objects.create(name="private")
        Membership.objects.create(room=room, user=self.alice)
        self.client.force_authenticate(self.bob)
        self.assertEqual(self.client.get(f"/api/rooms/{room.id}/messages/").status_code, 404)

    def test_history_is_cursor_paginated(self):
        room = Room.objects.create(name="busy")
        Membership.objects.create(room=room, user=self.alice)
        Message.objects.bulk_create(
            [Message(room=room, sender=self.alice, body=str(i)) for i in range(60)]
        )
        self.client.force_authenticate(self.alice)
        res = self.client.get(f"/api/rooms/{room.id}/messages/")
        self.assertEqual(len(res.data["results"]), 50)
        self.assertIsNotNone(res.data["next"])