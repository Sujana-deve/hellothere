from rest_framework import serializers

from .models import Message, Room


class RoomSerializer(serializers.ModelSerializer):
    class Meta:
        model = Room
        fields = ["id", "name", "invite_code", "created_at"]
        read_only_fields = ["id", "invite_code", "created_at"]


class JoinSerializer(serializers.Serializer):
    invite_code = serializers.CharField(max_length=32)


class MessageSerializer(serializers.ModelSerializer):
    sender = serializers.CharField(source="sender.username", read_only=True)

    class Meta:
        model = Message
        fields = ["id", "sender", "body", "created_at"]