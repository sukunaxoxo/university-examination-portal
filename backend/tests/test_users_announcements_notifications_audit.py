"""
Tests for user management, profiles, dashboards, settings, announcements,
notifications, audit logs (Property 13), cross-role security sweep (Property 14),
and management commands.
"""
from datetime import timedelta

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings
from django.utils import timezone

from announcements.models import Announcement
from audit.models import AuditLog
from common.audit import audit_action
from notifications.models import Notification
from tests.conftest import login_as

pytestmark = pytest.mark.django_db


class TestUsersProfilesDashboardsSettings:
    def test_admin_user_lifecycle_and_self_deactivation_blocked(self, api_client, institution):
        login_as(api_client, "admin1", "ADMIN")

        # Admin cannot create another ADMIN via POST /admin/users/
        bad_role = api_client.post(
            "/api/v1/admin/users/",
            {
                "role": "ADMIN",
                "first_name": "Evil",
                "last_name": "Admin",
                "email": "evil@example.edu",
                "username": "eviladmin",
                "identifier": "ADM-99",
                "department_id": str(institution["dept_cs"].id),
            },
            format="json",
        )
        assert bad_role.status_code == 400

        # Duplicate email/username/identifier rejected with field details
        dup = api_client.post(
            "/api/v1/admin/users/",
            {
                "role": "STUDENT",
                "first_name": "Dup",
                "last_name": "User",
                "email": "student1@example.edu",
                "username": "student1",
                "identifier": "CS-001",
                "department_id": str(institution["dept_cs"].id),
            },
            format="json",
        )
        assert dup.status_code == 400
        assert set(dup.data["error"]["details"].keys()) >= {"email", "username", "identifier"}

        # Create valid student
        cr = api_client.post(
            "/api/v1/admin/users/",
            {
                "role": "STUDENT",
                "first_name": "Neha",
                "last_name": "Verma",
                "email": "neha@example.edu",
                "username": "neha.v",
                "identifier": "CS-099",
                "department_id": str(institution["dept_cs"].id),
                "class_id": str(institution["cls_a"].id),
            },
            format="json",
        )
        assert cr.status_code == 201
        uid = cr.data["user"]["id"]

        # Self-deactivation blocked with 409 CONFLICT
        self_deact = api_client.post(f"/api/v1/admin/users/{institution['admin'].id}/deactivate/")
        assert self_deact.status_code == 409
        assert self_deact.data["error"]["code"] == "CONFLICT"

        # Deactivate & reactivate target user
        deact = api_client.post(f"/api/v1/admin/users/{uid}/deactivate/")
        assert deact.status_code == 200 and deact.data["status"] == "DEACTIVATED"
        act = api_client.post(f"/api/v1/admin/users/{uid}/activate/")
        assert act.status_code == 200 and act.data["status"] == "ACTIVE"

    def test_student_profile_prevents_escalation(self, api_client, institution):
        login_as(api_client, "student1", "STUDENT")
        resp = api_client.patch(
            "/api/v1/student/profile/",
            {
                "phone": "9876543210",
                "address": "Room 101",
                "roll_number": "HACKED",
                "role": "ADMIN",
                "is_staff": True,
                "is_superuser": True,
            },
            format="json",
        )
        assert resp.status_code == 200
        assert resp.data["phone"] == "9876543210"
        assert resp.data["roll_number"] == "CS-001"
        stu = institution["stu1_user"]
        stu.refresh_from_db()
        assert stu.role == "STUDENT" and not stu.is_staff and not stu.is_superuser

    def test_dashboards_analytics_and_settings(self, api_client, institution):
        login_as(api_client, "student1", "STUDENT")
        sd = api_client.get("/api/v1/student/dashboard/")
        assert sd.status_code == 200
        assert set(sd.data.keys()) >= {"profile", "metrics", "next_exam", "upcoming", "recent_results", "announcements"}

        login_as(api_client, "faculty1", "FACULTY")
        fd = api_client.get("/api/v1/faculty/dashboard/")
        assert fd.status_code == 200
        assert set(fd.data.keys()) >= {"profile", "metrics", "schedule", "recent", "submission_trend", "class_performance"}
        fa = api_client.get("/api/v1/faculty/analytics/")
        assert fa.status_code == 200

        login_as(api_client, "admin1", "ADMIN")
        ad = api_client.get("/api/v1/admin/dashboard/")
        assert ad.status_code == 200
        assert set(ad.data.keys()) >= {"metrics", "activity", "participation", "department_distribution", "recent_users", "recent_audit", "notices"}

        gs = api_client.get("/api/v1/admin/settings/")
        assert gs.status_code == 200
        assert "DJANGO_SECRET_KEY" not in gs.data and "DATABASE_URL" not in gs.data
        ps = api_client.patch(
            "/api/v1/admin/settings/",
            {"maintenance_banner_enabled": True, "maintenance_message": "Planned maintenance"},
            format="json",
        )
        assert ps.status_code == 200 and ps.data["maintenance_banner_enabled"] is True


class TestAnnouncementsNotificationsAudit:
    def test_public_and_audience_filtered_announcements(self, api_client, institution):
        now = timezone.now()
        # Draft, faculty-only, and expired announcements must NOT appear in public feed
        Announcement.objects.create(
            title="Draft Secret",
            summary="Draft",
            body="Body",
            status="DRAFT",
            audience="ALL",
            author=institution["admin"],
            visible_from=now - timedelta(hours=1),
        )
        Announcement.objects.create(
            title="Faculty Only",
            summary="Faculty",
            body="Body",
            status="PUBLISHED",
            audience="FACULTY",
            author=institution["admin"],
            visible_from=now - timedelta(hours=1),
            published_at=now - timedelta(hours=1),
        )
        Announcement.objects.create(
            title="Expired Notice",
            summary="Old",
            body="Body",
            status="PUBLISHED",
            audience="ALL",
            author=institution["admin"],
            visible_from=now - timedelta(days=5),
            visible_until=now - timedelta(days=1),
            published_at=now - timedelta(days=5),
        )

        pub = api_client.get("/api/v1/public/announcements/")
        assert pub.status_code == 200
        titles = [a["title"] for a in pub.data["results"]]
        assert titles == ["Public Exam Notice"]

        pub_id = pub.data["results"][0]["id"]
        det = api_client.get(f"/api/v1/public/announcements/{pub_id}/")
        assert det.status_code == 200 and "related" in det.data

        inst = api_client.get("/api/v1/public/institution/")
        assert inst.status_code == 200 and "name" in inst.data

        # Faculty cannot create ALL-audience announcement
        login_as(api_client, "faculty1", "FACULTY")
        bad_fac = api_client.post(
            "/api/v1/faculty/announcements/",
            {
                "title": "Bad",
                "summary": "Bad",
                "body": "Body",
                "category": "GENERAL",
                "priority": "NORMAL",
                "audience": "ALL",
                "audience_class_ids": [],
                "status": "PUBLISHED",
            },
            format="json",
        )
        assert bad_fac.status_code == 400

    def test_notifications_isolation_and_idempotency(self, api_client, institution):
        n1 = Notification.objects.create(
            recipient=institution["stu1_user"],
            notification_type="ACCOUNT_NOTICE",
            title="Welcome",
            message="Hello student1",
            target_url="/student/dashboard",
        )
        Notification.objects.create(
            recipient=institution["admin"],
            notification_type="ACCOUNT_NOTICE",
            title="Admin Notice",
            message="Hello admin",
            target_url="/admin/dashboard",
        )

        login_as(api_client, "student2", "STUDENT")
        assert api_client.post(f"/api/v1/student/notifications/{n1.id}/read/").status_code == 404

        login_as(api_client, "student1", "STUDENT")
        lst = api_client.get("/api/v1/student/notifications/")
        assert lst.status_code == 200 and lst.data["count"] == 1
        assert api_client.post(f"/api/v1/student/notifications/{n1.id}/read/").status_code == 200
        assert api_client.post(f"/api/v1/student/notifications/{n1.id}/read/").status_code == 200
        assert api_client.post("/api/v1/student/notifications/read-all/").status_code == 200

        login_as(api_client, "admin1", "ADMIN")
        alst = api_client.get("/api/v1/admin/notifications/")
        assert alst.status_code == 200 and alst.data["count"] == 1

    # Property 13: Audit log append-only & secret stripping
    def test_property_13_audit_log_append_only_and_redaction(self, api_client, institution):
        audit_action(
            None,
            "test.event",
            "User",
            target_id=institution["stu1_user"].id,
            metadata={"password": "secret!", "token": "jwt!", "note": "safe"},
        )
        log = AuditLog.objects.filter(action="test.event").first()
        assert log is not None
        assert "password" not in log.metadata and "token" not in log.metadata
        assert log.metadata["note"] == "safe"

        login_as(api_client, "admin1", "ADMIN")
        # List endpoint is readable
        list_resp = api_client.get("/api/v1/admin/audit-logs/")
        assert list_resp.status_code == 200
        # No detail route registered — audit logs are list-only (append-only guarantee)
        detail_resp = api_client.get(f"/api/v1/admin/audit-logs/{log.id}/")
        assert detail_resp.status_code == 404

    # Property 14: Cross-role access always blocked + query parameter validation
    def test_property_14_cross_role_security_sweep(self, api_client, institution):
        faculty_endpoints = [
            "/api/v1/faculty/dashboard/",
            "/api/v1/faculty/questions/",
            "/api/v1/faculty/examinations/",
            "/api/v1/faculty/quizzes/",
            "/api/v1/faculty/analytics/",
            "/api/v1/faculty/announcements/",
            "/api/v1/faculty/notifications/",
        ]
        admin_endpoints = [
            "/api/v1/admin/dashboard/",
            "/api/v1/admin/users/",
            "/api/v1/admin/departments/",
            "/api/v1/admin/classes/",
            "/api/v1/admin/subjects/",
            "/api/v1/admin/examinations/",
            "/api/v1/admin/results/",
            "/api/v1/admin/announcements/",
            "/api/v1/admin/audit-logs/",
            "/api/v1/admin/settings/",
            "/api/v1/admin/notifications/",
        ]

        login_as(api_client, "student1", "STUDENT")
        for url in faculty_endpoints + admin_endpoints:
            r = api_client.get(url)
            assert r.status_code in (403, 404), f"Student accessed {url} -> {r.status_code}"

        # Query param validation rejects invalid enums/UUIDs with 400
        assert api_client.get("/api/v1/student/examinations/?state=BOGUS").status_code == 400
        assert api_client.get("/api/v1/student/examinations/?subject=not-a-uuid").status_code == 400

        login_as(api_client, "faculty1", "FACULTY")
        for url in admin_endpoints:
            r = api_client.get(url)
            assert r.status_code in (403, 404), f"Faculty accessed {url} -> {r.status_code}"


class TestManagementCommands:
    def test_seed_demo_data_requires_debug_and_is_idempotent(self, db):
        with override_settings(DEBUG=False):
            with pytest.raises(CommandError):
                call_command("seed_demo_data")

        with override_settings(DEBUG=True):
            call_command("seed_demo_data")
            call_command("seed_demo_data")
            from accounts.models import User

            assert User.objects.filter(username="student.demo").count() == 1
            assert User.objects.filter(username="faculty.demo").count() == 1
            call_command("auto_submit_expired")
