from django.urls import path

from announcements.views import (
    FacultyAnnouncementDetailView,
    FacultyAnnouncementListCreateView,
)

urlpatterns = [
    path("announcements/", FacultyAnnouncementListCreateView.as_view(), name="faculty-announcement-list"),
    path("announcements/<uuid:pk>/", FacultyAnnouncementDetailView.as_view(), name="faculty-announcement-detail"),
]
