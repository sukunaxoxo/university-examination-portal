from django.urls import path

from academics.views import (
    AdminClassArchiveView,
    AdminClassDetailView,
    AdminClassListCreateView,
    AdminDepartmentArchiveView,
    AdminDepartmentDetailView,
    AdminDepartmentListCreateView,
    AdminFacultyAssignView,
    AdminStudentBulkAssignView,
    AdminSubjectArchiveView,
    AdminSubjectDetailView,
    AdminSubjectListCreateView,
)

urlpatterns = [
    path("departments/", AdminDepartmentListCreateView.as_view(), name="admin-department-list"),
    path("departments/<uuid:pk>/", AdminDepartmentDetailView.as_view(), name="admin-department-detail"),
    path("departments/<uuid:pk>/archive/", AdminDepartmentArchiveView.as_view(), name="admin-department-archive"),
    path("classes/", AdminClassListCreateView.as_view(), name="admin-class-list"),
    path("classes/<uuid:pk>/", AdminClassDetailView.as_view(), name="admin-class-detail"),
    path("classes/<uuid:pk>/archive/", AdminClassArchiveView.as_view(), name="admin-class-archive"),
    path("subjects/", AdminSubjectListCreateView.as_view(), name="admin-subject-list"),
    path("subjects/<uuid:pk>/", AdminSubjectDetailView.as_view(), name="admin-subject-detail"),
    path("subjects/<uuid:pk>/archive/", AdminSubjectArchiveView.as_view(), name="admin-subject-archive"),
    path("assignments/students/", AdminStudentBulkAssignView.as_view(), name="admin-assign-students"),
    path("assignments/faculty/", AdminFacultyAssignView.as_view(), name="admin-assign-faculty"),
]
