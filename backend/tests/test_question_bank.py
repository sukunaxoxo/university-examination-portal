"""
Question Bank tests: validation, subject assignment guard, ownership, in-use deletion,
filters, and pagination.
"""
import pytest

from tests.conftest import login_as

pytestmark = pytest.mark.django_db


class TestQuestionBank:
    def test_create_question_subject_assignment_guard(self, api_client, institution):
        login_as(api_client, "faculty1", "FACULTY")
        # faculty1 is NOT assigned to subj_sig (EC201)
        resp = api_client.post(
            "/api/v1/faculty/questions/",
            {
                "subject_id": str(institution["subj_sig"].id),
                "topic": "Fourier",
                "difficulty": "EASY",
                "question_type": "TRUE_FALSE",
                "question_text": "Signals can be periodic.",
                "default_marks": 2,
                "is_active": True,
                "options": [
                    {"option_text": "True", "option_order": 1, "is_correct": True},
                    {"option_text": "False", "option_order": 2, "is_correct": False},
                ],
                "correct_text": None,
            },
            format="json",
        )
        assert resp.status_code == 403
        assert resp.data["error"]["code"] == "PERMISSION_DENIED"

    def test_question_type_option_validation(self, api_client, institution):
        login_as(api_client, "faculty1", "FACULTY")
        subj_id = str(institution["subj_dbms"].id)

        # SINGLE_CHOICE with 2 correct options -> 400
        r1 = api_client.post(
            "/api/v1/faculty/questions/",
            {
                "subject_id": subj_id,
                "topic": "SQL",
                "difficulty": "EASY",
                "question_type": "SINGLE_CHOICE",
                "question_text": "Invalid single choice",
                "default_marks": 2,
                "options": [
                    {"option_text": "A", "option_order": 1, "is_correct": True},
                    {"option_text": "B", "option_order": 2, "is_correct": True},
                ],
            },
            format="json",
        )
        assert r1.status_code == 400

        # SHORT_ANSWER without correct_text -> 400
        r2 = api_client.post(
            "/api/v1/faculty/questions/",
            {
                "subject_id": subj_id,
                "topic": "SQL",
                "difficulty": "EASY",
                "question_type": "SHORT_ANSWER",
                "question_text": "Missing key",
                "default_marks": 2,
                "options": [],
                "correct_text": "",
            },
            format="json",
        )
        assert r2.status_code == 400

    def test_cross_faculty_ownership_and_delete_guards(self, api_client, institution):
        q1 = institution["questions"][0]  # owned by faculty1, used in live_exam
        login_as(api_client, "faculty2", "FACULTY")

        patch_resp = api_client.patch(
            f"/api/v1/faculty/questions/{q1.id}/",
            {"question_text": "Hijacked"},
            format="json",
        )
        assert patch_resp.status_code == 403

        # faculty1 cannot delete q1 while in use -> 409 QUESTION_IN_USE
        login_as(api_client, "faculty1", "FACULTY")
        del_in_use = api_client.delete(f"/api/v1/faculty/questions/{q1.id}/")
        assert del_in_use.status_code == 409
        assert del_in_use.data["error"]["code"] == "QUESTION_IN_USE"

        # Create unused question and delete -> 204
        created = api_client.post(
            "/api/v1/faculty/questions/",
            {
                "subject_id": str(institution["subj_dbms"].id),
                "topic": "Views",
                "difficulty": "MEDIUM",
                "question_type": "TRUE_FALSE",
                "question_text": "Views store virtual queries.",
                "default_marks": 1,
                "options": [
                    {"option_text": "True", "option_order": 1, "is_correct": True},
                    {"option_text": "False", "option_order": 2, "is_correct": False},
                ],
            },
            format="json",
        )
        assert created.status_code == 201
        qid = created.data["id"]
        assert api_client.delete(f"/api/v1/faculty/questions/{qid}/").status_code == 204

    def test_list_filters_pagination_and_usage_fields(self, api_client, institution):
        login_as(api_client, "faculty1", "FACULTY")
        resp = api_client.get(
            "/api/v1/faculty/questions/?difficulty=EASY&question_type=SINGLE_CHOICE&search=partial"
        )
        assert resp.status_code == 200
        assert set(resp.data.keys()) == {"count", "next", "previous", "results"}
        assert resp.data["count"] == 1
        item = resp.data["results"][0]
        assert item["usage_count"] >= 1
        assert item["used_in_locked_exam"] is True
