from django.urls import path

from audit.views import AdminAuditLogListView

urlpatterns = [
    path("audit-logs/", AdminAuditLogListView.as_view(), name="admin-audit-logs"),
]
