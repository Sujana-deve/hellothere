from django.urls import path

from .views import MessageListView, RoomListCreateView , WsTicketView

urlpatterns = [
    path("rooms/", RoomListCreateView.as_view()),
    path("rooms/<int:room_id>/messages/", MessageListView.as_view()),
        path("ws-ticket/", WsTicketView.as_view()),
]