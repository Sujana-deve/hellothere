from django.core.cache import cache
from rest_framework.test import APITestCase


class AuthTests(APITestCase):
    creds = {"username": "sam", "password": "Str0ng-pass-99"}

    def setUp(self):
        cache.clear()

    def test_register_then_login(self):
        self.assertEqual(self.client.post("/api/auth/register/", self.creds).status_code, 201)
        res = self.client.post("/api/auth/login/", self.creds)
        self.assertEqual(res.status_code, 200)
        self.assertIn("token", res.data)

    def test_password_not_returned(self):
        res = self.client.post("/api/auth/register/", self.creds)
        self.assertNotIn("password", res.data)

    def test_weak_password_rejected(self):
        res = self.client.post("/api/auth/register/", {"username": "sam", "password": "123"})
        self.assertEqual(res.status_code, 400)

    def test_duplicate_username_rejected(self):
        self.client.post("/api/auth/register/", self.creds)
        self.assertEqual(self.client.post("/api/auth/register/", self.creds).status_code, 400)