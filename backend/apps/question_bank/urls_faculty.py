from django.urls import path

from question_bank.views import (
    FacultyQuestionDetailView,
    FacultyQuestionListCreateView,
    FacultyQuizDetailView,
    FacultyQuizListCreateView,
)

urlpatterns = [
    path("questions/", FacultyQuestionListCreateView.as_view(), name="faculty-question-list"),
    path("questions/<uuid:pk>/", FacultyQuestionDetailView.as_view(), name="faculty-question-detail"),
    path("quizzes/", FacultyQuizListCreateView.as_view(), name="faculty-quiz-list"),
    path("quizzes/<uuid:pk>/", FacultyQuizDetailView.as_view(), name="faculty-quiz-detail"),
]
