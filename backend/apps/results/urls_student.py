from django.urls import path

from results.views import (
    StudentAnalyticsView,
    StudentHistoryView,
    StudentResultDetailView,
    StudentResultListView,
)

urlpatterns = [
    path("results/", StudentResultListView.as_view(), name="student-result-list"),
    path("results/<uuid:pk>/", StudentResultDetailView.as_view(), name="student-result-detail"),
    path("history/", StudentHistoryView.as_view(), name="student-history"),
    path("analytics/", StudentAnalyticsView.as_view(), name="student-analytics"),
]
