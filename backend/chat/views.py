from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.generics import ListAPIView, ListCreateAPIView
from rest_framework.pagination import CursorPagination
from django.core.cache import cache
import secrets

from rest_framework.response import Response
from rest_framework import status
from rest_framework.views import APIView

from .models import Membership, Message, Room
from .serializers import MessageSerializer, RoomSerializer


class RoomListCreateView(ListCreateAPIView):
    serializer_class = RoomSerializer

    def get_queryset(self):
        return Room.objects.filter(memberships__user=self.request.user).order_by("-created_at")

    @transaction.atomic
    def perform_create(self, serializer):
        room = serializer.save()
        Membership.objects.create(room=room, user=self.request.user)


class MessageCursorPagination(CursorPagination):
    page_size = 50
    ordering = "-created_at"


class MessageListView(ListAPIView):
    serializer_class = MessageSerializer
    pagination_class = MessageCursorPagination

    def get_queryset(self):
        rooms = Room.objects.filter(memberships__user=self.request.user)
        room = get_object_or_404(rooms, pk=self.kwargs["room_id"])
        return Message.objects.filter(room=room).select_related("sender")

class WsTicketView(APIView):
    def post(self, request):
        ticket = secrets.token_urlsafe(32)
        cache.set(f"wsticket:{ticket}", request.user.id, timeout=30)
        return Response({"ticket": ticket})