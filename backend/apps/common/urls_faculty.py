from django.urls import path

from common.views import FacultyAnalyticsView, FacultyDashboardView

urlpatterns = [
    path("dashboard/", FacultyDashboardView.as_view(), name="faculty-dashboard"),
    path("analytics/", FacultyAnalyticsView.as_view(), name="faculty-analytics"),
]
