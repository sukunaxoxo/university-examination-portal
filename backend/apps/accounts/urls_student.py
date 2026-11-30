from django.urls import include, path

from accounts.views_users import StudentProfileView
from notifications.urls import notification_urlpatterns

urlpatterns = [
    path("profile/", StudentProfileView.as_view(), name="student-profile"),
    path("", include("common.urls_student")),
    path("", include("academics.urls_student")),
    path("", include("attempts.urls_student")),
    path("", include("results.urls_student")),
    *notification_urlpatterns("STUDENT"),
]
