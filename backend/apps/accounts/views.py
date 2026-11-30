"""
Authentication and password management views.
"""
import hashlib
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.core.mail import send_mail
from django.db.models import Q
from django.middleware.csrf import get_token
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import exceptions, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.authentication import enforce_csrf
from accounts.serializers import (
    AuthUserSerializer,
    ChangePasswordSerializer,
    ForgotPasswordSerializer,
    LoginInputSerializer,
    ResetPasswordSerializer,
    validate_password_strength,
)
from common.audit import audit_action
from common.exceptions import (
    InvalidCredentialsError,
    PortalRoleMismatchError,
    TokenExpiredError,
    TokenInvalidError,
)
from common.permissions import IsActiveUser, ensure_active_user

User = get_user_model()


def _set_auth_cookies(response, refresh: RefreshToken):
    jwt_cfg = settings.SIMPLE_JWT
    access_cookie = jwt_cfg.get("AUTH_COOKIE", "access_token")
    refresh_cookie = jwt_cfg.get("REFRESH_COOKIE", "refresh_token")
    httponly = jwt_cfg.get("AUTH_COOKIE_HTTP_ONLY", True)
    secure = jwt_cfg.get("AUTH_COOKIE_SECURE", False)
    samesite = jwt_cfg.get("AUTH_COOKIE_SAMESITE", "Lax")
    path = jwt_cfg.get("AUTH_COOKIE_PATH", "/")

    access_max_age = int(jwt_cfg["ACCESS_TOKEN_LIFETIME"].total_seconds())
    refresh_max_age = int(jwt_cfg["REFRESH_TOKEN_LIFETIME"].total_seconds())

    response.set_cookie(
        access_cookie,
        str(refresh.access_token),
        max_age=access_max_age,
        httponly=httponly,
        secure=secure,
        samesite=samesite,
        path=path,
    )
    response.set_cookie(
        refresh_cookie,
        str(refresh),
        max_age=refresh_max_age,
        httponly=httponly,
        secure=secure,
        samesite=samesite,
        path=path,
    )


def _clear_auth_cookies(response):
    jwt_cfg = settings.SIMPLE_JWT
    path = jwt_cfg.get("AUTH_COOKIE_PATH", "/")
    samesite = jwt_cfg.get("AUTH_COOKIE_SAMESITE", "Lax")
    response.delete_cookie(jwt_cfg.get("AUTH_COOKIE", "access_token"), path=path, samesite=samesite)
    response.delete_cookie(jwt_cfg.get("REFRESH_COOKIE", "refresh_token"), path=path, samesite=samesite)


def _reset_cache_key(uid: str, token: str) -> str:
    digest = hashlib.sha256(f"{uid}:{token}".encode("utf-8")).hexdigest()
    return f"pwd_reset_used:{digest}"


@method_decorator(ensure_csrf_cookie, name="dispatch")
class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        serializer = LoginInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ident = serializer.validated_data["username_or_email"].strip()
        password = serializer.validated_data["password"]
        portal = serializer.validated_data["portal"]

        user = User.objects.filter(Q(username__iexact=ident) | Q(email__iexact=ident)).first()
        if not user or not user.check_password(password):
            audit_action(
                request,
                "auth.login",
                "User",
                target_label=ident,
                outcome="FAILED",
                metadata={"portal": portal},
            )
            raise InvalidCredentialsError("The username or password is incorrect.")

        if user.role != portal:
            audit_action(
                request,
                "auth.login",
                "Portal",
                target_id=user.id,
                target_label=portal,
                outcome="DENIED",
                actor=user,
                metadata={"expected_role": user.role, "portal": portal},
            )
            raise PortalRoleMismatchError("This account is not authorized to access this portal.")

        ensure_active_user(user)

        refresh = RefreshToken.for_user(user)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])

        get_token(request)
        response = Response({"user": AuthUserSerializer(user).data}, status=status.HTTP_200_OK)
        _set_auth_cookies(response, refresh)

        audit_action(
            request,
            "auth.login",
            "User",
            target_id=user.id,
            target_label=user.full_name,
            outcome="SUCCESS",
            actor=user,
        )
        return response


@method_decorator(ensure_csrf_cookie, name="dispatch")
class MeView(APIView):
    permission_classes = [IsAuthenticated, IsActiveUser]

    def get(self, request):
        get_token(request)
        return Response(AuthUserSerializer(request.user).data, status=status.HTTP_200_OK)


class TokenRefreshView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        if request.COOKIES.get("csrftoken"):
            enforce_csrf(request)
        refresh_cookie = settings.SIMPLE_JWT.get("REFRESH_COOKIE", "refresh_token")
        raw_refresh = request.COOKIES.get(refresh_cookie)
        if not raw_refresh:
            raise TokenExpiredError("Refresh token not provided or expired.")

        try:
            old_refresh = RefreshToken(raw_refresh)
            user_id = old_refresh.get(settings.SIMPLE_JWT.get("USER_ID_CLAIM", "user_id"))
            user = User.objects.get(pk=user_id)
            ensure_active_user(user)
            if settings.SIMPLE_JWT.get("BLACKLIST_AFTER_ROTATION", True):
                old_refresh.blacklist()
            new_refresh = RefreshToken.for_user(user)
        except (TokenError, User.DoesNotExist) as exc:
            raise TokenExpiredError("Session expired. Please sign in again.") from exc

        response = Response({"detail": "Token refreshed."}, status=status.HTTP_200_OK)
        _set_auth_cookies(response, new_refresh)
        return response


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if request.COOKIES.get(settings.SIMPLE_JWT.get("AUTH_COOKIE", "access_token")) and not (
            request.user and request.user.is_authenticated
        ):
            # CookieJWTAuthentication already checked CSRF when access_token was valid.
            pass
        elif request.COOKIES.get(settings.SIMPLE_JWT.get("REFRESH_COOKIE", "refresh_token")):
            if request.COOKIES.get("csrftoken"):
                enforce_csrf(request)

        refresh_cookie = settings.SIMPLE_JWT.get("REFRESH_COOKIE", "refresh_token")
        raw_refresh = request.COOKIES.get(refresh_cookie)
        actor = request.user if request.user and request.user.is_authenticated else None

        if raw_refresh:
            try:
                token = RefreshToken(raw_refresh)
                if actor is None:
                    uid = token.get(settings.SIMPLE_JWT.get("USER_ID_CLAIM", "user_id"))
                    actor = User.objects.filter(pk=uid).first()
                token.blacklist()
            except TokenError:
                pass

        response = Response({"detail": "Signed out."}, status=status.HTTP_200_OK)
        _clear_auth_cookies(response)
        if actor:
            audit_action(
                request,
                "auth.logout",
                "User",
                target_id=actor.id,
                target_label=actor.full_name,
                actor=actor,
            )
        return response


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "forgot"

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip()

        user = User.objects.filter(email__iexact=email).first()
        if user and user.status == User.Status.ACTIVE:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            reset_url = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/reset-password?uid={uid}&token={token}"
            send_mail(
                subject="Password Reset — University Examination Portal",
                message=(
                    f"Hello {user.full_name},\n\n"
                    f"Use the link below to reset your password (valid for 1 hour):\n{reset_url}\n"
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=True,
            )
            audit_action(
                request,
                "password.forgot",
                "User",
                target_id=user.id,
                target_label=user.full_name,
                actor=user,
            )

        return Response(
            {"detail": "If an account exists for this address, a reset link has been sent."},
            status=status.HTTP_200_OK,
        )


class ResetPasswordView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        uid = serializer.validated_data["uid"]
        token = serializer.validated_data["token"]
        new_password = serializer.validated_data["new_password"]

        if cache.get(_reset_cache_key(uid, token)):
            raise TokenExpiredError("This reset link has already been used.", status_code=400)

        try:
            user_pk = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_pk)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist) as exc:
            raise TokenInvalidError("This reset link is invalid.") from exc

        if not default_token_generator.check_token(user, token):
            # Distinguish expired timestamp from malformed/tampered token
            parts = token.split("-")
            if len(parts) == 2:
                try:
                    ts_b36 = parts[0]
                    ts = int(ts_b36, 36)
                    # If token timestamp was older than PASSWORD_RESET_TIMEOUT, it expired
                    from datetime import datetime
                    age = (timezone.now() - timezone.make_aware(datetime(2001, 1, 1)) - timedelta(seconds=ts)).total_seconds()
                    if age > settings.PASSWORD_RESET_TIMEOUT:
                        raise TokenExpiredError("This reset link has expired.", status_code=400)
                except ValueError:
                    pass
            raise TokenInvalidError("This reset link is invalid.")

        validate_password_strength(new_password, user=user, field_name="new_password")
        user.set_password(new_password)
        user.save(update_fields=["password", "updated_at"])
        cache.set(_reset_cache_key(uid, token), True, timeout=settings.PASSWORD_RESET_TIMEOUT)

        audit_action(
            request,
            "password.reset",
            "User",
            target_id=user.id,
            target_label=user.full_name,
            actor=user,
        )
        return Response({"detail": "Password updated."}, status=status.HTTP_200_OK)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated, IsActiveUser]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        current_password = serializer.validated_data["current_password"]
        new_password = serializer.validated_data["new_password"]

        if not request.user.check_password(current_password):
            raise exceptions.ValidationError({"current_password": ["Current password is incorrect."]})

        validate_password_strength(new_password, user=request.user, field_name="new_password")
        request.user.set_password(new_password)
        request.user.save(update_fields=["password", "updated_at"])

        audit_action(
            request,
            "password.change",
            "User",
            target_id=request.user.id,
            target_label=request.user.full_name,
            actor=request.user,
        )
        return Response({"detail": "Password changed."}, status=status.HTTP_200_OK)
