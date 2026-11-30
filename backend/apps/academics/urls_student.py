from django.urls import path

from academics.views import StudentSubjectListView

urlpatterns = [
    path("subjects/", StudentSubjectListView.as_view(), name="student-subject-list"),
]
