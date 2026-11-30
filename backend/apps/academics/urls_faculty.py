from django.urls import path

from academics.views import FacultyClassListView, FacultySubjectListView

urlpatterns = [
    path("subjects/", FacultySubjectListView.as_view(), name="faculty-subject-list"),
    path("classes/", FacultyClassListView.as_view(), name="faculty-class-list"),
]
