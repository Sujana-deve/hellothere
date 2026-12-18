from django.core.cache import cache
from rest_framework.test import APITestCase

from accounts.models import User

from .models import Membership, Room


class JoinTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.alice = User.objects.create_user("alice", password="Str0ng-pass-99")
        self.bob = User.objects.create_user("bob", password="Str0ng-pass-99")
        self.room = Room.objects.create(name="r")
        Membership.objects.create(room=self.room, user=self.alice)

    def test_join_then_read_history(self):
        self.client.force_authenticate(self.bob)
        url = f"/api/rooms/{self.room.id}/messages/"
        self.assertEqual(self.client.get(url).status_code, 404)
        res = self.client.post("/api/rooms/join/", {"invite_code": self.room.invite_code})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.client.get(url).status_code, 200)

    def test_join_twice_is_safe(self):
        self.client.force_authenticate(self.bob)
        for _ in range(2):
            res = self.client.post("/api/rooms/join/", {"invite_code": self.room.invite_code})
            self.assertEqual(res.status_code, 200)
        self.assertEqual(Membership.objects.filter(room=self.room, user=self.bob).count(), 1)

    def test_bad_code_404(self):
        self.client.force_authenticate(self.bob)
        res = self.client.post("/api/rooms/join/", {"invite_code": "nope"})
        self.assertEqual(res.status_code, 404)

    def test_join_requires_login(self):
        res = self.client.post("/api/rooms/join/", {"invite_code": self.room.invite_code})
        self.assertEqual(res.status_code, 401)