"""
Evaluation, Decimal precision, negative marking, student results/history/analytics,
and Properties 7, 8, 9, 11.
"""
from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP

import pytest
from django.utils import timezone
from hypothesis import HealthCheck, given, settings as h_settings, strategies as st

from attempts.models import AttemptAnswer, ExamAttempt
from attempts.services import EvaluationService
from examinations.models import Examination
from results.models import Result
from tests.conftest import login_as

pytestmark = pytest.mark.django_db

HIDDEN_RESULT_KEYS = {
    "score",
    "percentage",
    "grade",
    "correct_count",
    "incorrect_count",
    "unanswered_count",
}


class TestEvaluationAndResults:
    def test_mixed_question_types_evaluation_and_visibility(self, api_client, institution):
        live = institution["live_exam"]
        login_as(api_client, "student1", "STUDENT")
        start = api_client.post(f"/api/v1/student/examinations/{live.id}/start/")
        att_id = start.data["attempt_id"]
        eqs = start.data["questions"]  # q1 (2), q2 (4), q3 (2), q4 (2)

        # Answer q1 correct, q2 partial (wrong), q3 correct, q4 case-insensitive correct -> 2 + 0 + 2 + 2 = 6/10
        api_client.patch(
            f"/api/v1/student/attempts/{att_id}/answers/",
            {
                "answers": [
                    {
                        "question_id": eqs[0]["id"],
                        "selected_option_ids": [institution["q1_correct_id"]],
                        "text_answer": None,
                        "is_marked_for_review": False,
                    },
                    {
                        "question_id": eqs[1]["id"],
                        "selected_option_ids": [institution["q2_correct_ids"][0]],
                        "text_answer": None,
                        "is_marked_for_review": False,
                    },
                    {
                        "question_id": eqs[2]["id"],
                        "selected_option_ids": [institution["q3_correct_id"]],
                        "text_answer": None,
                        "is_marked_for_review": False,
                    },
                    {
                        "question_id": eqs[3]["id"],
                        "selected_option_ids": [],
                        "text_answer": "  primary key ",
                        "is_marked_for_review": False,
                    },
                ],
                "client_request_id": "eval-1",
            },
            format="json",
        )
        api_client.post(
            f"/api/v1/student/attempts/{att_id}/submit/",
            {"confirm": True, "client_request_id": "sub-1"},
            format="json",
        )

        # Before publication, hidden keys must NOT appear (Property 11)
        res_obj = Result.objects.get(attempt_id=att_id)
        detail_pending = api_client.get(f"/api/v1/student/results/{res_obj.id}/")
        assert detail_pending.status_code == 200
        assert detail_pending.data["publication_status"] == "PENDING"
        for k in HIDDEN_RESULT_KEYS:
            assert k not in detail_pending.data

        # Student2 cannot view Student1's result (404 IDOR)
        login_as(api_client, "student2", "STUDENT")
        assert api_client.get(f"/api/v1/student/results/{res_obj.id}/").status_code == 404

        # Faculty completes, evaluates, publishes
        Examination.objects.filter(pk=live.id).update(status=Examination.Status.COMPLETED)
        login_as(api_client, "faculty1", "FACULTY")
        assert api_client.post(f"/api/v1/faculty/examinations/{live.id}/evaluate/").status_code == 200
        assert api_client.post(f"/api/v1/faculty/examinations/{live.id}/results/publish/").status_code == 200

        # Now student1 sees score=6.0, percentage=60.0, grade=B+
        login_as(api_client, "student1", "STUDENT")
        detail_pub = api_client.get(f"/api/v1/student/results/{res_obj.id}/")
        assert detail_pub.status_code == 200
        assert detail_pub.data["score"] == 6.0
        assert detail_pub.data["percentage"] == 60.0
        assert detail_pub.data["grade"] == "B+"
        assert detail_pub.data["correct_count"] == 3
        assert detail_pub.data["incorrect_count"] == 1
        assert detail_pub.data["review"] is not None

        # History & Analytics & Admin Results
        hist = api_client.get("/api/v1/student/history/")
        assert hist.status_code == 200 and hist.data["count"] == 1
        analytics = api_client.get("/api/v1/student/analytics/")
        assert analytics.status_code == 200 and analytics.data["attempts"] == 1

        login_as(api_client, "admin1", "ADMIN")
        admin_res = api_client.get("/api/v1/admin/results/")
        assert admin_res.status_code == 200 and len(admin_res.data["rows"]) == 1

    # Properties 7, 8, 9: Objective evaluation correctness, Decimal invariant, negative marking gate
    @h_settings(max_examples=12, deadline=None, suppress_health_check=[HealthCheck.function_scoped_fixture])
    @given(
        neg_enabled=st.booleans(),
        q1_choice=st.sampled_from(["correct", "wrong", "blank"]),
        q2_choice=st.sampled_from(["correct", "partial", "wrong", "blank"]),
        q3_choice=st.sampled_from(["correct", "wrong", "blank"]),
    )
    def test_properties_7_8_9_evaluation_invariants(
        self, institution, neg_enabled, q1_choice, q2_choice, q3_choice
    ):
        live = institution["live_exam"]
        Result.objects.filter(attempt__examination=live).delete()
        ExamAttempt.objects.filter(examination=live).delete()
        live.negative_marking = neg_enabled
        live.negative_mark_value = Decimal("0.50")
        live.save(update_fields=["negative_marking", "negative_mark_value"])

        attempt = ExamAttempt.objects.create(
            examination=live,
            student=institution["stu1"],
            attempt_number=1,
            deadline_at=timezone.now() + timedelta(minutes=30),
            status=ExamAttempt.Status.SUBMITTED,
            submitted_at=timezone.now(),
        )
        eqs = list(live.exam_questions.order_by("question_order"))

        expected = Decimal("0.00")
        # q1 (SINGLE_CHOICE, 2 marks)
        if q1_choice == "correct":
            AttemptAnswer.objects.create(
                attempt=attempt, exam_question=eqs[0], selected_option_ids=[institution["q1_correct_id"]]
            )
            expected += Decimal("2.00")
        elif q1_choice == "wrong":
            AttemptAnswer.objects.create(
                attempt=attempt, exam_question=eqs[0], selected_option_ids=[institution["q1_wrong_id"]]
            )
            if neg_enabled:
                expected -= Decimal("0.50")

        # q2 (MULTIPLE_CHOICE, 4 marks)
        if q2_choice == "correct":
            AttemptAnswer.objects.create(
                attempt=attempt, exam_question=eqs[1], selected_option_ids=institution["q2_correct_ids"]
            )
            expected += Decimal("4.00")
        elif q2_choice == "partial":
            AttemptAnswer.objects.create(
                attempt=attempt, exam_question=eqs[1], selected_option_ids=[institution["q2_correct_ids"][0]]
            )
            if neg_enabled:
                expected -= Decimal("0.50")
        elif q2_choice == "wrong":
            AttemptAnswer.objects.create(
                attempt=attempt, exam_question=eqs[1], selected_option_ids=[institution["q2_wrong_id"]]
            )
            if neg_enabled:
                expected -= Decimal("0.50")

        # q3 (TRUE_FALSE, 2 marks)
        if q3_choice == "correct":
            AttemptAnswer.objects.create(
                attempt=attempt, exam_question=eqs[2], selected_option_ids=[institution["q3_correct_id"]]
            )
            expected += Decimal("2.00")
        elif q3_choice == "wrong":
            wrong_q3 = str(institution["questions"][2].options.get(is_correct=False).id)
            AttemptAnswer.objects.create(
                attempt=attempt, exam_question=eqs[2], selected_option_ids=[wrong_q3]
            )
            if neg_enabled:
                expected -= Decimal("0.50")

        res = EvaluationService.evaluate_attempt(attempt)
        assert isinstance(res.score, Decimal)
        assert isinstance(res.percentage, Decimal)
        assert res.score == expected
        expected_pct = ((expected / Decimal("10.00")) * Decimal("100")).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        assert res.percentage == expected_pct
        if not neg_enabled:
            assert res.score >= Decimal("0.00")
