"""
Top-level URL configuration.
All application routes are served under /api/v1/.
"""
import uuid

from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path, re_path


def api_not_found(request, *args, **kwargs):
    return JsonResponse(
        {
            "error": {
                "code": "NOT_FOUND",
                "message": "The requested resource was not found.",
                "details": {},
                "request_id": str(uuid.uuid4()),
            }
        },
        status=404,
    )


urlpatterns = [
    path("django-admin/", admin.site.urls),
    path(
        "api/v1/",
        include([
            path("auth/", include("accounts.urls_auth")),
            path("student/", include("accounts.urls_student")),
            path("faculty/", include("accounts.urls_faculty")),
            path("admin/", include("accounts.urls_admin")),
            path("public/", include("announcements.urls_public")),
            re_path(r"^.*$", api_not_found),
        ]),
    ),
]
