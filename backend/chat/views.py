import secrets

from django.core.cache import cache
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.generics import DestroyAPIView, ListAPIView, ListCreateAPIView
from rest_framework.pagination import CursorPagination
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import Membership, Message, Room
from .serializers import JoinSerializer, MessageSerializer, RoomSerializer


class RoomListCreateView(ListCreateAPIView):
    serializer_class = RoomSerializer

    def get_queryset(self):
        return Room.objects.filter(memberships__user=self.request.user).order_by("-created_at")

    @transaction.atomic
    def perform_create(self, serializer):
        room = serializer.save(owner=self.request.user)
        Membership.objects.create(room=room, user=self.request.user)


class RoomDetailView(DestroyAPIView):
    def get_queryset(self):
        return Room.objects.filter(owner=self.request.user)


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
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ticket"

    def post(self, request):
        ticket = secrets.token_urlsafe(32)
        cache.set(f"wsticket:{ticket}", request.user.id, timeout=30)
        return Response({"ticket": ticket})


class JoinRoomView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "join"

    def post(self, request):
        serializer = JoinSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        room = get_object_or_404(Room, invite_code=serializer.validated_data["invite_code"])
        Membership.objects.get_or_create(room=room, user=request.user)
        return Response(RoomSerializer(room).data)