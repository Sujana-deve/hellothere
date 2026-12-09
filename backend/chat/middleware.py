from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache

from accounts.models import User


@database_sync_to_async
def get_user(user_id):
    return User.objects.filter(pk=user_id).first() or AnonymousUser()


class TicketAuthMiddleware(BaseMiddleware):
    async def __call__(self, scope, receive, send):
        ticket = parse_qs(scope["query_string"].decode()).get("ticket", [""])[0]
        key = f"wsticket:{ticket}"
        user_id = await cache.aget(key)
        await cache.adelete(key)
        scope["user"] = await get_user(user_id) if user_id else AnonymousUser()
        return await super().__call__(scope, receive, send)