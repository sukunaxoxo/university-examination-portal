"""
Custom DRF permission classes for role-based and object-level authorization.
"""
from rest_framework.permissions import BasePermission

from common.exceptions import AccountStatusError


ACCOUNT_STATUS_CODE_MAP = {
    "PENDING": ("ACCOUNT_PENDING", "This account is awaiting approval."),
    "SUSPENDED": ("ACCOUNT_SUSPENDED", "This account has been suspended."),
    "DEACTIVATED": ("ACCOUNT_DEACTIVATED", "This account has been deactivated."),
}


def ensure_active_user(user):
    """Raise AccountStatusError if an authenticated user is not ACTIVE."""
    if not user or not user.is_authenticated:
        return False
    if user.status != "ACTIVE":
        code, msg = ACCOUNT_STATUS_CODE_MAP.get(
            user.status, ("ACCOUNT_INACTIVE", "This account is not active.")
        )
        raise AccountStatusError(detail=msg, code=code, status_code=403)
    if not user.is_active:
        raise AccountStatusError(
            detail="This account is not active.",
            code="ACCOUNT_INACTIVE",
            status_code=403,
        )
    return True


class IsActiveUser(BasePermission):
    """Rejects unauthenticated requests and any user whose status != ACTIVE."""

    def has_permission(self, request, view):
        return ensure_active_user(request.user)


class IsStudent(IsActiveUser):
    """Requires authenticated active user with role == STUDENT."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role == "STUDENT"


class IsFaculty(IsActiveUser):
    """Requires authenticated active user with role == FACULTY."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role == "FACULTY"


class IsAdmin(IsActiveUser):
    """Requires authenticated active user with role == ADMIN."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role == "ADMIN"


class IsStudentOrFaculty(IsActiveUser):
    """Requires authenticated active user with role in {STUDENT, FACULTY}."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in ("STUDENT", "FACULTY")


class IsExamOwner(IsFaculty):
    """Object-level: examination creator matches authenticated faculty user."""

    message = "Only the examination owner can perform this action."

    def has_object_permission(self, request, view, obj):
        return obj.creator_id == request.user.id


class IsAssignedFaculty(IsFaculty):
    """Object-level: faculty is creator or actively assigned to subject + class."""

    def has_object_permission(self, request, view, obj):
        if obj.creator_id == request.user.id:
            return True
        from academics.models import FacultyAssignment

        class_ids = list(obj.assignments.values_list("academic_class_id", flat=True))
        return FacultyAssignment.objects.filter(
            faculty_id=request.user.id,
            subject_id=obj.subject_id,
            academic_class_id__in=class_ids,
            is_active=True,
        ).exists()


class IsAttemptOwner(IsStudent):
    """Object-level: attempt belongs to the authenticated student."""

    def has_object_permission(self, request, view, obj):
        return obj.student_id == request.user.id


class IsResultOwner(IsStudent):
    """Object-level: result belongs to the authenticated student."""

    def has_object_permission(self, request, view, obj):
        return obj.attempt.student_id == request.user.id


class IsAnnouncementAudience(BasePermission):
    """Object-level: checks announcement audience against requesting user."""

    def has_object_permission(self, request, view, obj):
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            return obj.status == "PUBLISHED" and obj.audience == "ALL"
        if user.role == "ADMIN":
            return True
        if obj.author_id == user.id:
            return True
        if obj.status != "PUBLISHED":
            return False
        if obj.audience == "ALL":
            return True
        if obj.audience == "STUDENTS" and user.role == "STUDENT":
            return True
        if obj.audience == "FACULTY" and user.role == "FACULTY":
            return True
        if obj.audience == "CLASSES" and user.role == "STUDENT":
            profile = getattr(user, "student_profile", None)
            if profile and profile.academic_class_id:
                return str(profile.academic_class_id) in [str(c) for c in (obj.audience_class_ids or [])]
        return False
