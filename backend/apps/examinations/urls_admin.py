from django.urls import path

from examinations.views import (
    AdminExaminationCancelView,
    AdminExaminationDetailView,
    AdminExaminationListView,
)

urlpatterns = [
    path("examinations/", AdminExaminationListView.as_view(), name="admin-exam-list"),
    path("examinations/<uuid:pk>/", AdminExaminationDetailView.as_view(), name="admin-exam-detail"),
    path("examinations/<uuid:pk>/cancel/", AdminExaminationCancelView.as_view(), name="admin-exam-cancel"),
]
