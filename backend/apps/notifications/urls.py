from django.urls import path

from notifications.views import (
    NotificationListView,
    NotificationMarkAllReadView,
    NotificationMarkReadView,
)


def notification_urlpatterns(role: str):
    return [
        path("notifications/", NotificationListView.as_view(required_role=role), name=f"{role.lower()}-notif-list"),
        path("notifications/read-all/", NotificationMarkAllReadView.as_view(required_role=role), name=f"{role.lower()}-notif-read-all"),
        path("notifications/<uuid:pk>/read/", NotificationMarkReadView.as_view(required_role=role), name=f"{role.lower()}-notif-read"),
    ]
