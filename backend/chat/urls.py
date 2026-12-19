from django.urls import path

from .views import JoinRoomView, MessageListView, RoomDetailView, RoomListCreateView, WsTicketView

urlpatterns = [
    path("rooms/", RoomListCreateView.as_view()),
    path("rooms/join/", JoinRoomView.as_view()),
    path("rooms/<int:pk>/", RoomDetailView.as_view()),
    path("rooms/<int:room_id>/messages/", MessageListView.as_view()),
    path("ws-ticket/", WsTicketView.as_view()),
]