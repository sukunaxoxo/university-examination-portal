from django.urls import path

from examinations.views import (
    FacultyExamCancelView,
    FacultyExamEvaluateView,
    FacultyExamPublishResultsView,
    FacultyExamPublishView,
    FacultyExamResultsView,
    FacultyExamScheduleView,
    FacultyExamSubmissionsView,
    FacultyExaminationDetailView,
    FacultyExaminationListCreateView,
)

urlpatterns = [
    path("examinations/", FacultyExaminationListCreateView.as_view(), name="faculty-exam-list"),
    path("examinations/<uuid:pk>/", FacultyExaminationDetailView.as_view(), name="faculty-exam-detail"),
    path("examinations/<uuid:pk>/schedule/", FacultyExamScheduleView.as_view(), name="faculty-exam-schedule"),
    path("examinations/<uuid:pk>/publish/", FacultyExamPublishView.as_view(), name="faculty-exam-publish"),
    path("examinations/<uuid:pk>/cancel/", FacultyExamCancelView.as_view(), name="faculty-exam-cancel"),
    path("examinations/<uuid:pk>/evaluate/", FacultyExamEvaluateView.as_view(), name="faculty-exam-evaluate"),
    path("examinations/<uuid:pk>/submissions/", FacultyExamSubmissionsView.as_view(), name="faculty-exam-submissions"),
    path("examinations/<uuid:pk>/results/", FacultyExamResultsView.as_view(), name="faculty-exam-results"),
    path("examinations/<uuid:pk>/results/publish/", FacultyExamPublishResultsView.as_view(), name="faculty-exam-results-publish"),
]
