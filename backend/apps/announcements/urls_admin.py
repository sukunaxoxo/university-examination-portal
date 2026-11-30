from django.urls import path

from announcements.views import (
    AdminAnnouncementArchiveView,
    AdminAnnouncementDetailView,
    AdminAnnouncementListCreateView,
    AdminAnnouncementPublishView,
)

urlpatterns = [
    path("announcements/", AdminAnnouncementListCreateView.as_view(), name="admin-announcement-list"),
    path("announcements/<uuid:pk>/", AdminAnnouncementDetailView.as_view(), name="admin-announcement-detail"),
    path("announcements/<uuid:pk>/publish/", AdminAnnouncementPublishView.as_view(), name="admin-announcement-publish"),
    path("announcements/<uuid:pk>/archive/", AdminAnnouncementArchiveView.as_view(), name="admin-announcement-archive"),
]
