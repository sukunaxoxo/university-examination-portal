"""
Authentication and password management integration & property-based tests.
Covers Properties 1, 2, 3 and Requirements 3.x, 4.x, 21.2.
"""
import re

import pytest
from django.core import mail
from django.core.cache import cache
from hypothesis import HealthCheck, given, settings as h_settings, strategies as st
from rest_framework.test import APIClient

from accounts.models import User
from tests.conftest import TEST_PASSWORD, login_as

pytestmark = pytest.mark.django_db


class TestAuthentication:
    def test_valid_login_per_role_and_me(self, api_client, institution):
        for uname, role in [("student1", "STUDENT"), ("faculty1", "FACULTY"), ("admin1", "ADMIN")]:
            resp = login_as(api_client, uname, role)
            assert resp.data["user"]["role"] == role
            assert "access_token" in resp.cookies
            assert "refresh_token" in resp.cookies
            assert resp.cookies["access_token"]["httponly"]
            me = api_client.get("/api/v1/auth/me/")
            assert me.status_code == 200
            assert me.data["username"] == uname

    def test_login_with_email(self, api_client, institution):
        resp = login_as(api_client, "student1@example.edu", "STUDENT")
        assert resp.data["user"]["username"] == "student1"

    def test_unauthenticated_me_returns_401(self, api_client, db):
        resp = api_client.get("/api/v1/auth/me/")
        assert resp.status_code == 401
        assert resp.data["error"]["code"] == "NOT_AUTHENTICATED"

    def test_invalid_password_returns_400_generic(self, api_client, institution):
        r1 = api_client.post(
            "/api/v1/auth/login/",
            {"username_or_email": "student1", "password": "wrong", "portal": "STUDENT"},
            format="json",
        )
        r2 = api_client.post(
            "/api/v1/auth/login/",
            {"username_or_email": "nobody", "password": "wrong", "portal": "STUDENT"},
            format="json",
        )
        assert r1.status_code == 400 and r2.status_code == 400
        assert r1.data["error"]["code"] == "INVALID_CREDENTIALS"
        assert r1.data["error"]["message"] == r2.data["error"]["message"]

    @pytest.mark.parametrize(
        "status_val,expected_code",
        [
            (User.Status.PENDING, "ACCOUNT_PENDING"),
            (User.Status.SUSPENDED, "ACCOUNT_SUSPENDED"),
            (User.Status.DEACTIVATED, "ACCOUNT_DEACTIVATED"),
        ],
    )
    def test_inactive_account_denied(self, api_client, institution, status_val, expected_code):
        u = institution["stu1_user"]
        u.status = status_val
        u.save(update_fields=["status"])
        resp = api_client.post(
            "/api/v1/auth/login/",
            {"username_or_email": "student1", "password": TEST_PASSWORD, "portal": "STUDENT"},
            format="json",
        )
        assert resp.status_code == 403
        assert resp.data["error"]["code"] == expected_code

    def test_login_rate_limiting(self, api_client, institution):
        for _ in range(5):
            r = api_client.post(
                "/api/v1/auth/login/",
                {"username_or_email": "student1", "password": "wrong", "portal": "STUDENT"},
                format="json",
            )
            assert r.status_code == 400
        r6 = api_client.post(
            "/api/v1/auth/login/",
            {"username_or_email": "student1", "password": "wrong", "portal": "STUDENT"},
            format="json",
        )
        assert r6.status_code == 429
        assert r6.data["error"]["code"] == "RATE_LIMITED"

    def test_refresh_rotates_and_blacklists_old_token(self, api_client, institution):
        login_as(api_client, "student1", "STUDENT")
        old_refresh = api_client.cookies["refresh_token"].value
        r1 = api_client.post("/api/v1/auth/token/refresh/")
        assert r1.status_code == 200
        new_refresh = api_client.cookies["refresh_token"].value
        assert new_refresh != old_refresh

        # Replay old blacklisted refresh token
        api_client.cookies["refresh_token"] = old_refresh
        r2 = api_client.post("/api/v1/auth/token/refresh/")
        assert r2.status_code == 401
        assert r2.data["error"]["code"] == "TOKEN_EXPIRED"

    def test_csrf_enforced_on_cookie_unsafe_methods(self, institution):
        client = APIClient(enforce_csrf_checks=True)
        resp = client.post(
            "/api/v1/auth/login/",
            {"username_or_email": "student1", "password": TEST_PASSWORD, "portal": "STUDENT"},
            format="json",
        )
        assert resp.status_code == 200
        csrf_token = resp.cookies["csrftoken"].value

        # Unsafe method without X-CSRFToken fails
        bad = client.patch("/api/v1/student/profile/", {"phone": "9999999999"}, format="json")
        assert bad.status_code == 403

        # With X-CSRFToken succeeds
        good = client.patch(
            "/api/v1/student/profile/",
            {"phone": "9999999999"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        assert good.status_code == 200

    # Property 1: Portal-role mismatch always rejected
    @h_settings(max_examples=12, deadline=None, suppress_health_check=[HealthCheck.function_scoped_fixture])
    @given(
        actual_role=st.sampled_from(["STUDENT", "FACULTY", "ADMIN"]),
        portal=st.sampled_from(["STUDENT", "FACULTY", "ADMIN"]),
    )
    def test_property_1_portal_role_mismatch_rejected(self, institution, actual_role, portal):
        cache.clear()
        username = {"STUDENT": "student1", "FACULTY": "faculty1", "ADMIN": "admin1"}[actual_role]
        client = APIClient()
        resp = client.post(
            "/api/v1/auth/login/",
            {"username_or_email": username, "password": TEST_PASSWORD, "portal": portal},
            format="json",
        )
        if actual_role != portal:
            assert resp.status_code == 403
            assert resp.data["error"]["code"] == "PORTAL_ROLE_MISMATCH"
        else:
            assert resp.status_code == 200

    # Property 2: Logout invalidates refresh token
    @h_settings(max_examples=6, deadline=None, suppress_health_check=[HealthCheck.function_scoped_fixture])
    @given(role=st.sampled_from(["STUDENT", "FACULTY", "ADMIN"]))
    def test_property_2_logout_invalidates_refresh(self, institution, role):
        cache.clear()
        username = {"STUDENT": "student1", "FACULTY": "faculty1", "ADMIN": "admin1"}[role]
        client = APIClient()
        login_resp = login_as(client, username, role)
        saved_refresh = login_resp.cookies["refresh_token"].value

        out = client.post("/api/v1/auth/logout/")
        assert out.status_code == 200

        client.cookies["refresh_token"] = saved_refresh
        ref = client.post("/api/v1/auth/token/refresh/")
        assert ref.status_code == 401
        assert ref.data["error"]["code"] == "TOKEN_EXPIRED"


class TestPasswordManagement:
    def test_forgot_password_does_not_reveal_existence(self, api_client, institution):
        r1 = api_client.post("/api/v1/auth/password/forgot/", {"email": "student1@example.edu"}, format="json")
        r2 = api_client.post("/api/v1/auth/password/forgot/", {"email": "missing@example.edu"}, format="json")
        assert r1.status_code == 200 and r2.status_code == 200
        assert r1.data == r2.data
        assert len(mail.outbox) == 1

    def test_forgot_password_rate_limit(self, api_client, institution):
        for _ in range(3):
            r = api_client.post("/api/v1/auth/password/forgot/", {"email": "x@example.edu"}, format="json")
            assert r.status_code == 200
        r4 = api_client.post("/api/v1/auth/password/forgot/", {"email": "x@example.edu"}, format="json")
        assert r4.status_code == 429

    def test_reset_password_invalid_and_weak_rejected(self, api_client, institution):
        bad = api_client.post(
            "/api/v1/auth/password/reset/",
            {"uid": "bad", "token": "bad", "new_password": "NewStrong@2026"},
            format="json",
        )
        assert bad.status_code == 400
        assert bad.data["error"]["code"] == "TOKEN_INVALID"

        # Valid token + weak password -> VALIDATION_ERROR
        mail.outbox.clear()
        api_client.post("/api/v1/auth/password/forgot/", {"email": "student1@example.edu"}, format="json")
        body = mail.outbox[0].body
        match = re.search(r"uid=([^&\s]+)&token=([^\s]+)", body)
        uid, token = match.group(1), match.group(2)

        weak = api_client.post(
            "/api/v1/auth/password/reset/",
            {"uid": uid, "token": token, "new_password": "123"},
            format="json",
        )
        assert weak.status_code == 400
        assert weak.data["error"]["code"] == "VALIDATION_ERROR"
        assert "new_password" in weak.data["error"]["details"]

    # Property 3: Password reset token single-use
    def test_property_3_password_reset_token_single_use(self, api_client, institution):
        mail.outbox.clear()
        api_client.post("/api/v1/auth/password/forgot/", {"email": "student1@example.edu"}, format="json")
        match = re.search(r"uid=([^&\s]+)&token=([^\s]+)", mail.outbox[0].body)
        uid, token = match.group(1), match.group(2)

        first = api_client.post(
            "/api/v1/auth/password/reset/",
            {"uid": uid, "token": token, "new_password": "UpdatedPass@2026"},
            format="json",
        )
        assert first.status_code == 200

        second = api_client.post(
            "/api/v1/auth/password/reset/",
            {"uid": uid, "token": token, "new_password": "AnotherPass@2026"},
            format="json",
        )
        assert second.status_code == 400
        assert second.data["error"]["code"] == "TOKEN_EXPIRED"

    def test_change_password_checks_current_password(self, api_client, institution):
        login_as(api_client, "student1", "STUDENT")
        bad = api_client.post(
            "/api/v1/auth/password/change/",
            {"current_password": "wrong", "new_password": "StrongNew@2026"},
            format="json",
        )
        assert bad.status_code == 400
        assert "current_password" in bad.data["error"]["details"]

        good = api_client.post(
            "/api/v1/auth/password/change/",
            {"current_password": TEST_PASSWORD, "new_password": "StrongNew@2026"},
            format="json",
        )
        assert good.status_code == 200
