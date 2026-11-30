"""
Custom DRF exception handler producing the shared error envelope:
{ "error": { "code", "message", "details", "request_id" } }
"""
import logging
import uuid

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import set_rollback

logger = logging.getLogger(__name__)


class AppAPIException(exceptions.APIException):
    """Base APIException carrying explicit code, message, and optional details."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "VALIDATION_ERROR"
    default_detail = "The request could not be processed."

    def __init__(self, detail=None, code=None, status_code=None, details=None):
        if status_code is not None:
            self.status_code = status_code
        self.error_code = code or self.default_code
        self.extra_details = details if details is not None else {}
        super().__init__(detail=detail or self.default_detail, code=self.error_code)


class InvalidTransitionError(AppAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "The requested state transition is not allowed."
    default_code = "INVALID_TRANSITION"


class InUseError(AppAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "The resource is in use and cannot be modified."
    default_code = "IN_USE"


class QuestionInUseError(AppAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This question is used in an examination. Deactivate it instead."
    default_code = "QUESTION_IN_USE"


class ExamLockedError(AppAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This examination is locked and cannot be modified."
    default_code = "EXAM_LOCKED"


class ResultsNotReadyError(AppAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Results are available once the examination has completed."
    default_code = "RESULTS_NOT_READY"


class AttemptClosedError(AppAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "The attempt is closed and no longer accepts answers."
    default_code = "ATTEMPT_CLOSED"


class AttemptLimitReachedError(AppAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "You have already reached the maximum number of attempts for this examination."
    default_code = "ATTEMPT_LIMIT_REACHED"


class ExamNotAvailableError(AppAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This examination is not currently available."
    default_code = "EXAM_NOT_AVAILABLE"


class ConflictError(AppAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This action conflicts with the current state of the record."
    default_code = "CONFLICT"


class PortalRoleMismatchError(AppAPIException):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "This account is not authorized to access this portal."
    default_code = "PORTAL_ROLE_MISMATCH"


class InvalidCredentialsError(AppAPIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "The username or password is incorrect."
    default_code = "INVALID_CREDENTIALS"


class AccountStatusError(AppAPIException):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "This account is not active."
    default_code = "ACCOUNT_INACTIVE"


class TokenExpiredError(AppAPIException):
    status_code = status.HTTP_401_UNAUTHORIZED
    default_detail = "This token has expired."
    default_code = "TOKEN_EXPIRED"


class TokenInvalidError(AppAPIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "This token is invalid."
    default_code = "TOKEN_INVALID"


def _envelope(code, message, details=None, request_id=None):
    return {
        "error": {
            "code": code,
            "message": message,
            "details": details if details is not None else {},
            "request_id": request_id,
        }
    }


STATUS_CODE_MAP = {
    exceptions.ValidationError: ("VALIDATION_ERROR", "The request could not be processed."),
    exceptions.NotAuthenticated: ("NOT_AUTHENTICATED", "Authentication credentials were not provided."),
    exceptions.AuthenticationFailed: ("NOT_AUTHENTICATED", "Authentication credentials were invalid."),
    exceptions.PermissionDenied: ("PERMISSION_DENIED", "You do not have permission to perform this action."),
    exceptions.NotFound: ("NOT_FOUND", "The requested resource was not found."),
    exceptions.MethodNotAllowed: ("METHOD_NOT_ALLOWED", "The requested method is not allowed."),
    exceptions.Throttled: ("RATE_LIMITED", "Too many requests. Please try again later."),
}


def _normalize_validation_details(detail):
    if isinstance(detail, dict):
        out = {}
        for k, v in detail.items():
            if isinstance(v, list):
                out[str(k)] = [str(item) for item in v]
            elif isinstance(v, dict):
                out[str(k)] = [str(v)]
            else:
                out[str(k)] = [str(v)]
        return out
    if isinstance(detail, list):
        return {"non_field_errors": [str(item) for item in detail]}
    return {"non_field_errors": [str(detail)]}


def custom_exception_handler(exc, context):
    """Convert every exception to the shared error envelope."""
    request_id = str(uuid.uuid4())

    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()

    if isinstance(exc, AppAPIException):
        return Response(
            _envelope(exc.error_code, str(exc.detail), exc.extra_details, request_id),
            status=exc.status_code,
        )

    if isinstance(exc, exceptions.APIException):
        headers = {}
        if getattr(exc, "auth_header", None):
            headers["WWW-Authenticate"] = exc.auth_header
        if getattr(exc, "wait", None):
            headers["Retry-After"] = str(int(exc.wait))

        for exc_type, (code, message) in STATUS_CODE_MAP.items():
            if isinstance(exc, exc_type):
                details = {}
                if isinstance(exc, exceptions.ValidationError):
                    details = _normalize_validation_details(exc.detail)
                elif isinstance(exc.detail, str) and exc.detail:
                    message = exc.detail
                return Response(
                    _envelope(code, str(message), details, request_id),
                    status=exc.status_code,
                    headers=headers,
                )

        return Response(
            _envelope("SERVER_ERROR", "An unexpected error occurred.", {}, request_id),
            status=exc.status_code,
            headers=headers,
        )

    logger.exception("Unhandled server error", exc_info=exc)
    set_rollback()
    return Response(
        _envelope("SERVER_ERROR", "An unexpected error occurred.", {}, request_id),
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
