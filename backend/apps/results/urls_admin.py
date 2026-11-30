from django.urls import path

from results.views import AdminResultsSummaryView

urlpatterns = [
    path("results/", AdminResultsSummaryView.as_view(), name="admin-results-summary"),
]
