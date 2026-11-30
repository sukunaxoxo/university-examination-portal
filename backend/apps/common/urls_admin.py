from django.urls import path

from common.views import AdminDashboardView, AdminSettingsView

urlpatterns = [
    path("dashboard/", AdminDashboardView.as_view(), name="admin-dashboard"),
    path("settings/", AdminSettingsView.as_view(), name="admin-settings"),
]
