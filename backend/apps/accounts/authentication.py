"""
Cookie-based JWT authentication with CSRF enforcement on unsafe methods.
"""
from django.conf import settings
from rest_framework import exceptions
from rest_framework.authentication import CSRFCheck
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError


def enforce_csrf(request):
    """Enforce Django CSRF validation for cookie-authenticated unsafe requests."""

    def dummy_get_response(req):
        return None

    check = CSRFCheck(dummy_get_response)
    check.process_request(request)
    reason = check.process_view(request, None, (), {})
    if reason:
        raise exceptions.PermissionDenied(f"CSRF Failed: {reason}")


class CookieJWTAuthentication(JWTAuthentication):
    """Authenticate using the access_token HttpOnly cookie and enforce CSRF on unsafe methods."""

    def authenticate(self, request):
        cookie_name = settings.SIMPLE_JWT.get("AUTH_COOKIE", "access_token")
        raw_token = request.COOKIES.get(cookie_name)
        if raw_token is None:
            return None
        try:
            validated_token = self.get_validated_token(raw_token)
        except (InvalidToken, TokenError):
            return None

        user = self.get_user(validated_token)
        if request.method not in ("GET", "HEAD", "OPTIONS", "TRACE"):
            enforce_csrf(request)
        return user, validated_token

    def get_user(self, validated_token):
        """
        Resolve user from token without masking non-ACTIVE status as AuthenticationFailed,
        so IsActiveUser can return ACCOUNT_PENDING / ACCOUNT_SUSPENDED / ACCOUNT_DEACTIVATED.
        """
        try:
            user_id = validated_token[settings.SIMPLE_JWT.get("USER_ID_CLAIM", "user_id")]
        except KeyError as exc:
            raise InvalidToken("Token contained no recognizable user identification") from exc

        try:
            user = self.user_model.objects.get(**{settings.SIMPLE_JWT.get("USER_ID_FIELD", "id"): user_id})
        except self.user_model.DoesNotExist as exc:
            raise exceptions.AuthenticationFailed("User not found", code="user_not_found") from exc
        return user
