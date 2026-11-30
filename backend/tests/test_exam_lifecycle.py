"""
Examination lifecycle tests: transition matrix, schedule checks, edit locks,
submissions/results views, notifications, admin oversight, and Property 10.
"""
from datetime import timedelta

import pytest
from django.core.cache import cache
from django.utils import timezone
from hypothesis import HealthCheck, given, settings as h_settings, strategies as st

from examinations.models import ExamQuestion, Examination
from examinations.services import ExamLifecycleService
from notifications.models import Notification
from tests.conftest import login_as

pytestmark = pytest.mark.django_db


class TestExamLifecycle:
    def test_arbitrary_status_patch_rejected_and_locked_edit_rejected(self, api_client, institution):
        login_as(api_client, "faculty1", "FACULTY")
        draft = institution["draft_exam"]
        live = institution["live_exam"]

        r_patch_status = api_client.patch(
            f"/api/v1/faculty/examinations/{draft.id}/",
            {"status": "PUBLISHED"},
            format="json",
        )
        assert r_patch_status.status_code == 409
        assert r_patch_status.data["error"]["code"] == "INVALID_TRANSITION"

        r_locked = api_client.patch(
            f"/api/v1/faculty/examinations/{live.id}/",
            {"title": "Cannot Change Live Exam"},
            format="json",
        )
        assert r_locked.status_code == 409
        assert r_locked.data["error"]["code"] == "EXAM_LOCKED"

    def test_schedule_validation_and_legal_transitions(self, api_client, institution):
        login_as(api_client, "faculty1", "FACULTY")
        draft = institution["draft_exam"]

        # Illegal DRAFT -> LIVE directly
        bad_pub = api_client.post(f"/api/v1/faculty/examinations/{draft.id}/publish/")
        assert bad_pub.status_code == 409
        assert bad_pub.data["error"]["code"] == "INVALID_TRANSITION"

        # Results before COMPLETED -> 409 RESULTS_NOT_READY
        not_ready = api_client.get(f"/api/v1/faculty/examinations/{draft.id}/results/")
        assert not_ready.status_code == 409
        assert not_ready.data["error"]["code"] == "RESULTS_NOT_READY"

        # Schedule DRAFT -> SCHEDULED
        sched = api_client.post(f"/api/v1/faculty/examinations/{draft.id}/schedule/")
        assert sched.status_code == 200
        assert sched.data["status"] == "SCHEDULED"
        assert Notification.objects.filter(
            recipient=institution["stu1_user"], notification_type="EXAM_SCHEDULED"
        ).exists()

        # Publish SCHEDULED -> LIVE
        pub = api_client.post(f"/api/v1/faculty/examinations/{draft.id}/publish/")
        assert pub.status_code == 200
        assert pub.data["status"] == "LIVE"

        # Cancel LIVE -> CANCELLED
        can = api_client.post(f"/api/v1/faculty/examinations/{draft.id}/cancel/")
        assert can.status_code == 200
        assert can.data["status"] == "CANCELLED"

    def test_faculty_idor_and_admin_cancel(self, api_client, institution):
        live = institution["live_exam"]
        # faculty2 is NOT assigned to CS301/TY-CS-A -> 404
        login_as(api_client, "faculty2", "FACULTY")
        assert api_client.get(f"/api/v1/faculty/examinations/{live.id}/").status_code == 404

        # Admin oversight & cancel requires >= 10 char reason
        login_as(api_client, "admin1", "ADMIN")
        bad = api_client.post(
            f"/api/v1/admin/examinations/{live.id}/cancel/",
            {"reason": "short"},
            format="json",
        )
        assert bad.status_code == 400
        good = api_client.post(
            f"/api/v1/admin/examinations/{live.id}/cancel/",
            {"reason": "Emergency schedule conflict across departments."},
            format="json",
        )
        assert good.status_code == 200
        assert good.data["status"] == "CANCELLED"

    def test_evaluate_and_publish_results_flow(self, api_client, institution):
        live = institution["live_exam"]
        # Student starts & submits
        login_as(api_client, "student1", "STUDENT")
        start = api_client.post(f"/api/v1/student/examinations/{live.id}/start/")
        att_id = start.data["attempt_id"]
        sub = api_client.post(
            f"/api/v1/student/attempts/{att_id}/submit/",
            {"confirm": True, "client_request_id": "req-1"},
            format="json",
        )
        assert sub.status_code == 200

        # End window triggers COMPLETED
        live.end_at = timezone.now() - timedelta(minutes=1)
        live.save(update_fields=["end_at"])
        ExamLifecycleService.sync_expired_examinations()
        live.refresh_from_db()
        assert live.status == Examination.Status.COMPLETED

        login_as(api_client, "faculty1", "FACULTY")
        subs = api_client.get(f"/api/v1/faculty/examinations/{live.id}/submissions/")
        assert subs.status_code == 200
        assert subs.data["summary"]["assigned"] == 2
        assert subs.data["summary"]["submitted"] == 1

        ev = api_client.post(f"/api/v1/faculty/examinations/{live.id}/evaluate/")
        assert ev.status_code == 200
        assert ev.data["status"] == "EVALUATED"

        res = api_client.get(f"/api/v1/faculty/examinations/{live.id}/results/")
        assert res.status_code == 200
        assert len(res.data["students"]) == 1

        pub_res = api_client.post(f"/api/v1/faculty/examinations/{live.id}/results/publish/")
        assert pub_res.status_code == 200
        assert pub_res.data["status"] == "PUBLISHED"
        assert Notification.objects.filter(
            recipient=institution["stu1_user"], notification_type="RESULT_PUBLISHED"
        ).exists()

    # Property 10: ExamQuestion snapshot immutability
    @h_settings(max_examples=5, deadline=None, suppress_health_check=[HealthCheck.function_scoped_fixture])
    @given(
        new_text=st.text(
            alphabet=st.characters(blacklist_categories=("Cc", "Cs")),
            min_size=5,
            max_size=80,
        ).filter(lambda s: s.strip() != "")
    )
    def test_property_10_exam_question_snapshot_immutability(self, api_client, institution, new_text):
        live = institution["live_exam"]
        eq = live.exam_questions.first()
        original_snapshot_text = eq.question_snapshot["question_text"]

        cache.clear()
        login_as(api_client, "faculty1", "FACULTY")
        q = eq.original_question
        resp = api_client.patch(
            f"/api/v1/faculty/questions/{q.id}/",
            {
                "subject_id": str(q.subject_id),
                "topic": q.topic,
                "difficulty": q.difficulty,
                "question_type": q.question_type,
                "question_text": new_text,
                "default_marks": float(q.default_marks),
                "options": [
                    {
                        "option_text": o.option_text,
                        "option_order": o.option_order,
                        "is_correct": o.is_correct,
                    }
                    for o in q.options.all()
                ],
            },
            format="json",
        )
        assert resp.status_code == 200
        eq.refresh_from_db()
        assert eq.question_snapshot["question_text"] == original_snapshot_text
        assert all("is_correct" not in o for o in eq.question_snapshot.get("options", []))
