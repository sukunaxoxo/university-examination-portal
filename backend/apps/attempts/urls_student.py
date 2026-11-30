from django.urls import path

from attempts.views import (
    StudentAttemptDetailView,
    StudentAttemptSaveAnswersView,
    StudentAttemptSubmitView,
    StudentExaminationDetailView,
    StudentExaminationListView,
    StudentExaminationStartView,
    StudentPracticeAttemptDetailView,
    StudentPracticeAttemptSaveView,
    StudentPracticeAttemptSubmitView,
    StudentPracticeDetailView,
    StudentPracticeListView,
    StudentPracticeStartView,
)

urlpatterns = [
    path("examinations/", StudentExaminationListView.as_view(), name="student-exam-list"),
    path("examinations/<uuid:pk>/", StudentExaminationDetailView.as_view(), name="student-exam-detail"),
    path("examinations/<uuid:pk>/start/", StudentExaminationStartView.as_view(), name="student-exam-start"),
    path("attempts/<uuid:pk>/", StudentAttemptDetailView.as_view(), name="student-attempt-detail"),
    path("attempts/<uuid:pk>/answers/", StudentAttemptSaveAnswersView.as_view(), name="student-attempt-save"),
    path("attempts/<uuid:pk>/submit/", StudentAttemptSubmitView.as_view(), name="student-attempt-submit"),
    path("practice/", StudentPracticeListView.as_view(), name="student-practice-list"),
    path("practice/<uuid:pk>/", StudentPracticeDetailView.as_view(), name="student-practice-detail"),
    path("practice/<uuid:pk>/start/", StudentPracticeStartView.as_view(), name="student-practice-start"),
    path("practice-attempts/<uuid:pk>/", StudentPracticeAttemptDetailView.as_view(), name="student-practice-attempt-detail"),
    path("practice-attempts/<uuid:pk>/answers/", StudentPracticeAttemptSaveView.as_view(), name="student-practice-attempt-save"),
    path("practice-attempts/<uuid:pk>/submit/", StudentPracticeAttemptSubmitView.as_view(), name="student-practice-attempt-submit"),
]
