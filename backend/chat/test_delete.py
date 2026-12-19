from rest_framework.test import APITestCase

from accounts.models import User

from .models import Membership, Room


class DeleteRoomTests(APITestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", password="Str0ng-pass-99")
        self.bob = User.objects.create_user("bob", password="Str0ng-pass-99")
        self.room = Room.objects.create(name="r", owner=self.alice)
        Membership.objects.create(room=self.room, user=self.alice)
        Membership.objects.create(room=self.room, user=self.bob)

    def test_owner_can_delete(self):
        self.client.force_authenticate(self.alice)
        res = self.client.delete(f"/api/rooms/{self.room.id}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(Room.objects.filter(pk=self.room.id).exists())

    def test_member_cannot_delete(self):
        self.client.force_authenticate(self.bob)
        res = self.client.delete(f"/api/rooms/{self.room.id}/")
        self.assertEqual(res.status_code, 404)
        self.assertTrue(Room.objects.filter(pk=self.room.id).exists())

    def test_delete_requires_login(self):
        res = self.client.delete(f"/api/rooms/{self.room.id}/")
        self.assertEqual(res.status_code, 401)