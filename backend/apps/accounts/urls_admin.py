from django.urls import include, path

from notifications.urls import notification_urlpatterns

urlpatterns = [
    path("", include("common.urls_admin")),
    path("", include("accounts.urls_users_admin")),
    path("", include("academics.urls_admin")),
    path("", include("examinations.urls_admin")),
    path("", include("results.urls_admin")),
    path("", include("announcements.urls_admin")),
    path("", include("audit.urls_admin")),
    *notification_urlpatterns("ADMIN"),
]
