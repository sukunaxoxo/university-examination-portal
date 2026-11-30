from django.urls import include, path

from accounts.views_users import FacultyProfileView
from notifications.urls import notification_urlpatterns

urlpatterns = [
    path("profile/", FacultyProfileView.as_view(), name="faculty-profile"),
    path("", include("common.urls_faculty")),
    path("", include("academics.urls_faculty")),
    path("", include("question_bank.urls_faculty")),
    path("", include("examinations.urls_faculty")),
    path("", include("announcements.urls_faculty")),
    *notification_urlpatterns("FACULTY"),
]
