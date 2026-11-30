"""
Academic structure tests: CRUD, uniqueness, archive 409 guards, assignments, scoped lists.
"""
import pytest

from tests.conftest import login_as

pytestmark = pytest.mark.django_db


class TestAcademicStructure:
    def test_admin_department_crud_uniqueness_and_archive_guard(self, api_client, institution):
        login_as(api_client, "admin1", "ADMIN")

        # Duplicate department code -> 400 VALIDATION_ERROR
        dup = api_client.post(
            "/api/v1/admin/departments/",
            {"name": "CS Duplicate", "code": "cse", "description": ""},
            format="json",
        )
        assert dup.status_code == 400
        assert dup.data["error"]["code"] == "VALIDATION_ERROR"
        assert "code" in dup.data["error"]["details"]

        # Create + update
        created = api_client.post(
            "/api/v1/admin/departments/",
            {"name": "Mechanical", "code": "ME", "description": "Mech"},
            format="json",
        )
        assert created.status_code == 201
        dept_id = created.data["id"]
        upd = api_client.patch(f"/api/v1/admin/departments/{dept_id}/", {"name": "Mech Eng"}, format="json")
        assert upd.status_code == 200
        assert upd.data["name"] == "Mech Eng"

        # Archive department with active classes -> 409 IN_USE
        cs_id = institution["dept_cs"].id
        in_use = api_client.post(f"/api/v1/admin/departments/{cs_id}/archive/")
        assert in_use.status_code == 409
        assert in_use.data["error"]["code"] == "IN_USE"

        # Archive empty department succeeds
        ok = api_client.post(f"/api/v1/admin/departments/{dept_id}/archive/")
        assert ok.status_code == 200
        assert ok.data["is_active"] is False

    def test_class_uniqueness_and_archive_guard(self, api_client, institution):
        login_as(api_client, "admin1", "ADMIN")
        dept_cs = institution["dept_cs"]

        dup = api_client.post(
            "/api/v1/admin/classes/",
            {
                "name": "TY-CS-A",
                "department_id": str(dept_cs.id),
                "course": "B.Tech",
                "semester": 5,
                "academic_year": "2026-2027",
                "subject_ids": [],
            },
            format="json",
        )
        assert dup.status_code == 400
        assert "name" in dup.data["error"]["details"]

        # Class with LIVE exam cannot be archived -> 409 IN_USE
        cls_a = institution["cls_a"]
        arch = api_client.post(f"/api/v1/admin/classes/{cls_a.id}/archive/")
        assert arch.status_code == 409
        assert arch.data["error"]["code"] == "IN_USE"

    def test_subject_uniqueness_and_archive_guard(self, api_client, institution):
        login_as(api_client, "admin1", "ADMIN")
        subj = institution["subj_dbms"]
        arch = api_client.post(f"/api/v1/admin/subjects/{subj.id}/archive/")
        assert arch.status_code == 409
        assert arch.data["error"]["code"] == "IN_USE"

    def test_bulk_student_assignment_and_faculty_assignment(self, api_client, institution):
        login_as(api_client, "admin1", "ADMIN")
        cls_a = institution["cls_a"]
        stu1 = institution["stu1_user"]
        stu3 = institution["stu3_user"]  # ECE student -> department mismatch!

        resp = api_client.post(
            "/api/v1/admin/assignments/students/",
            {
                "student_ids": [str(stu1.id), str(stu3.id)],
                "academic_class_id": str(cls_a.id),
                "academic_year": "2026-2027",
            },
            format="json",
        )
        assert resp.status_code == 200
        by_id = {row["id"]: row for row in resp.data}
        assert by_id[str(stu1.id)]["ok"] is True
        assert by_id[str(stu3.id)]["ok"] is False

        fac_assign = api_client.post(
            "/api/v1/admin/assignments/faculty/",
            {
                "faculty_id": str(institution["fac1_user"].id),
                "subject_id": str(institution["subj_ml"].id),
                "academic_class_id": str(cls_a.id),
                "academic_year": "2026-2027",
            },
            format="json",
        )
        assert fac_assign.status_code == 200

    def test_scoped_faculty_and_student_listings(self, api_client, institution):
        login_as(api_client, "faculty1", "FACULTY")
        f_subjs = api_client.get("/api/v1/faculty/subjects/")
        assert f_subjs.status_code == 200
        codes = {s["code"] for s in f_subjs.data}
        assert codes == {"CS301", "CS302"}

        f_cls = api_client.get("/api/v1/faculty/classes/")
        assert f_cls.status_code == 200
        assert len(f_cls.data) == 1 and f_cls.data[0]["name"] == "TY-CS-A"

        login_as(api_client, "student1", "STUDENT")
        s_subjs = api_client.get("/api/v1/student/subjects/")
        assert s_subjs.status_code == 200
        assert {s["code"] for s in s_subjs.data} == {"CS301", "CS302"}

        # Admin routes denied to student/faculty
        assert api_client.get("/api/v1/admin/departments/").status_code == 403
