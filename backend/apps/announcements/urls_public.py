from django.urls import path

from announcements.views import (
    PublicAnnouncementDetailView,
    PublicAnnouncementListView,
    PublicInstitutionView,
)

urlpatterns = [
    path("institution/", PublicInstitutionView.as_view(), name="public-institution"),
    path("announcements/", PublicAnnouncementListView.as_view(), name="public-announcement-list"),
    path("announcements/<uuid:pk>/", PublicAnnouncementDetailView.as_view(), name="public-announcement-detail"),
]
