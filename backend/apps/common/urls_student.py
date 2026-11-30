from django.urls import path

from common.views import StudentDashboardView

urlpatterns = [
    path("dashboard/", StudentDashboardView.as_view(), name="student-dashboard"),
]
