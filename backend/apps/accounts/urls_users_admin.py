from django.urls import path

from accounts.models import User
from accounts.views_users import (
    AdminFacultyListView,
    AdminProfileView,
    AdminStudentListView,
    AdminUserDetailView,
    AdminUserListCreateView,
    AdminUserStatusActionView,
)

urlpatterns = [
    path("profile/", AdminProfileView.as_view(), name="admin-profile"),
    path("users/", AdminUserListCreateView.as_view(), name="admin-user-list"),
    path("users/<uuid:pk>/", AdminUserDetailView.as_view(), name="admin-user-detail"),
    path(
        "users/<uuid:pk>/activate/",
        AdminUserStatusActionView.as_view(target_status=User.Status.ACTIVE),
        name="admin-user-activate",
    ),
    path(
        "users/<uuid:pk>/deactivate/",
        AdminUserStatusActionView.as_view(target_status=User.Status.DEACTIVATED),
        name="admin-user-deactivate",
    ),
    path("students/", AdminStudentListView.as_view(), name="admin-student-list"),
    path("faculty/", AdminFacultyListView.as_view(), name="admin-faculty-list"),
]
