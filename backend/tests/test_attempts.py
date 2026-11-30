"""
Attempt engine, answer validation, lazy auto-submit, practice flow, and Properties 4, 5, 6, 12.
"""
from datetime import timedelta

import pytest
from django.utils import timezone
from hypothesis import HealthCheck, given, settings as h_settings, strategies as st

from attempts.models import AttemptAnswer, ExamAttempt
from results.models import Result
from tests.conftest import login_as

pytestmark = pytest.mark.django_db

FORBIDDEN_ACTIVE_KEYS = {"is_correct", "correct_option_ids", "correct_text", "answer_key", "explanation"}


def _assert_no_forbidden_keys(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            assert k not in FORBIDDEN_ACTIVE_KEYS, f"Forbidden key exposed: {k}"
            _assert_no_forbidden_keys(v)
    elif isinstance(obj, list):
        for item in obj:
            _assert_no_forbidden_keys(item)


class TestAttemptsAndPractice:
    def test_student_sees_only_assigned_non_draft_exams(self, api_client, institution):
        login_as(api_client, "student1", "STUDENT")
        lst = api_client.get("/api/v1/student/examinations/")
        assert lst.status_code == 200
        ids = {r["id"] for r in lst.data["results"]}
        assert str(institution["live_exam"].id) in ids
        assert str(institution["draft_exam"].id) not in ids

        # Student3 (ECE) gets 404 on CS live exam
        login_as(api_client, "student3", "STUDENT")
        assert api_client.get(f"/api/v1/student/examinations/{institution['live_exam'].id}/").status_code == 404

    def test_answer_validation_and_deadline_closure(self, api_client, institution):
        live = institution["live_exam"]
        login_as(api_client, "student1", "STUDENT")
        start = api_client.post(f"/api/v1/student/examinations/{live.id}/start/")
        att_id = start.data["attempt_id"]
        q1_id = start.data["questions"][0]["id"]
        assert "server_time" in start.data

        # Invalid option UUID -> 400
        bad_opt = api_client.patch(
            f"/api/v1/student/attempts/{att_id}/answers/",
            {
                "answers": [
                    {
                        "question_id": q1_id,
                        "selected_option_ids": ["00000000-0000-0000-0000-000000000000"],
                        "text_answer": None,
                        "is_marked_for_review": False,
                    }
                ],
                "client_request_id": "r1",
            },
            format="json",
        )
        assert bad_opt.status_code == 400

        # Student2 cannot access student1's attempt (IDOR -> 404)
        login_as(api_client, "student2", "STUDENT")
        assert api_client.get(f"/api/v1/student/attempts/{att_id}/").status_code == 404

        # Expire deadline -> PATCH answers returns 409 ATTEMPT_CLOSED
        ExamAttempt.objects.filter(pk=att_id).update(deadline_at=timezone.now() - timedelta(seconds=5))
        login_as(api_client, "student1", "STUDENT")
        closed = api_client.patch(
            f"/api/v1/student/attempts/{att_id}/answers/",
            {
                "answers": [
                    {
                        "question_id": q1_id,
                        "selected_option_ids": [institution["q1_correct_id"]],
                        "text_answer": None,
                        "is_marked_for_review": False,
                    }
                ],
                "client_request_id": "r2",
            },
            format="json",
        )
        assert closed.status_code == 409
        assert closed.data["error"]["code"] == "ATTEMPT_CLOSED"

    def test_attempt_limit_enforced(self, api_client, institution):
        live = institution["live_exam"]
        login_as(api_client, "student1", "STUDENT")
        att_id = api_client.post(f"/api/v1/student/examinations/{live.id}/start/").data["attempt_id"]
        api_client.post(
            f"/api/v1/student/attempts/{att_id}/submit/",
            {"confirm": True, "client_request_id": "s1"},
            format="json",
        )
        second = api_client.post(f"/api/v1/student/examinations/{live.id}/start/")
        assert second.status_code == 409
        assert second.data["error"]["code"] == "ATTEMPT_LIMIT_REACHED"

    # Property 4: Attempt resume preserves deadline
    def test_property_4_attempt_resume_preserves_deadline(self, api_client, institution):
        live = institution["live_exam"]
        login_as(api_client, "student1", "STUDENT")
        r1 = api_client.post(f"/api/v1/student/examinations/{live.id}/start/")
        r2 = api_client.post(f"/api/v1/student/examinations/{live.id}/start/")
        r3 = api_client.get(f"/api/v1/student/attempts/{r1.data['attempt_id']}/")
        assert r1.data["attempt_id"] == r2.data["attempt_id"]
        assert r1.data["deadline_at"] == r2.data["deadline_at"] == r3.data["deadline_at"]

    # Property 5: Idempotent submission
    @h_settings(max_examples=5, deadline=None, suppress_health_check=[HealthCheck.function_scoped_fixture])
    @given(n_submits=st.integers(min_value=2, max_value=5))
    def test_property_5_idempotent_submission(self, api_client, institution, n_submits):
        live = institution["live_exam"]
        ExamAttempt.objects.filter(examination=live).delete()
        login_as(api_client, "student1", "STUDENT")
        att_id = api_client.post(f"/api/v1/student/examinations/{live.id}/start/").data["attempt_id"]

        responses = [
            api_client.post(
                f"/api/v1/student/attempts/{att_id}/submit/",
                {"confirm": True, "client_request_id": "same-req"},
                format="json",
            )
            for _ in range(n_submits)
        ]
        for r in responses:
            assert r.status_code == 200
            assert r.data["attempt_id"] == att_id
            assert r.data["status"] == responses[0].data["status"]
        assert Result.objects.filter(attempt_id=att_id).count() == 1

    # Property 6: Answer save overwrites without duplication
    @h_settings(max_examples=5, deadline=None, suppress_health_check=[HealthCheck.function_scoped_fixture])
    @given(n_saves=st.integers(min_value=2, max_value=6))
    def test_property_6_answer_save_no_duplication(self, api_client, institution, n_saves):
        live = institution["live_exam"]
        ExamAttempt.objects.filter(examination=live).delete()
        login_as(api_client, "student1", "STUDENT")
        start = api_client.post(f"/api/v1/student/examinations/{live.id}/start/")
        att_id = start.data["attempt_id"]
        q1_id = start.data["questions"][0]["id"]

        for i in range(n_saves):
            opt = institution["q1_correct_id"] if i % 2 == 0 else institution["q1_wrong_id"]
            r = api_client.patch(
                f"/api/v1/student/attempts/{att_id}/answers/",
                {
                    "answers": [
                        {
                            "question_id": q1_id,
                            "selected_option_ids": [opt],
                            "text_answer": None,
                            "is_marked_for_review": i % 2 == 1,
                        }
                    ],
                    "client_request_id": f"save-{i}",
                },
                format="json",
            )
            assert r.status_code == 200
        assert AttemptAnswer.objects.filter(attempt_id=att_id, exam_question_id=q1_id).count() == 1

    # Property 12: Answer key never exposed during active attempt
    def test_property_12_answer_key_never_exposed(self, api_client, institution):
        live = institution["live_exam"]
        login_as(api_client, "student1", "STUDENT")
        start = api_client.post(f"/api/v1/student/examinations/{live.id}/start/")
        _assert_no_forbidden_keys(start.data)
        detail = api_client.get(f"/api/v1/student/attempts/{start.data['attempt_id']}/")
        _assert_no_forbidden_keys(detail.data)

    def test_practice_quiz_flow_and_separation_from_results(self, api_client, institution):
        quiz = institution["quiz"]
        login_as(api_client, "student1", "STUDENT")

        lst = api_client.get("/api/v1/student/practice/")
        assert lst.status_code == 200
        assert lst.data["count"] == 1

        start = api_client.post(f"/api/v1/student/practice/{quiz.id}/start/")
        assert start.status_code == 200
        _assert_no_forbidden_keys(start.data)
        pa_id = start.data["id"]

        # Instant feedback
        q1_id = str(institution["questions"][0].id)
        q4_id = str(institution["questions"][3].id)
        save_resp = api_client.patch(
            f"/api/v1/student/practice-attempts/{pa_id}/answers/",
            {
                "answers": [
                    {
                        "question_id": q1_id,
                        "selected_option_ids": [institution["q1_correct_id"]],
                        "text_answer": None,
                        "is_marked_for_review": False,
                    }
                ]
            },
            format="json",
        )
        assert save_resp.status_code == 200
        assert save_resp.data["feedback"]["is_correct"] is True
        assert save_resp.data["feedback"]["explanation"] is not None

        # Suppress explanations when show_explanations=False
        quiz.show_explanations = False
        quiz.save(update_fields=["show_explanations"])
        sub = api_client.post(
            f"/api/v1/student/practice-attempts/{pa_id}/submit/",
            {
                "answers": [
                    {
                        "question_id": q1_id,
                        "selected_option_ids": [institution["q1_correct_id"]],
                        "text_answer": None,
                        "is_marked_for_review": False,
                    },
                    {
                        "question_id": q4_id,
                        "selected_option_ids": [],
                        "text_answer": "primary key",
                        "is_marked_for_review": False,
                    },
                ]
            },
            format="json",
        )
        assert sub.status_code == 200
        assert sub.data["score"] == 2
        assert all(f["explanation"] is None for f in sub.data["feedback"])

        # Practice attempts do NOT create official exam results
        assert Result.objects.count() == 0
