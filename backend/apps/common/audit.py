"""
Non-blocking, append-only audit logging helper with sensitive-key redaction.
"""
import logging

from django.db import transaction

logger = logging.getLogger(__name__)

SENSITIVE_KEY_FRAGMENTS = (
    "password",
    "token",
    "secret",
    "cookie",
    "authorization",
    "answer",
    "selected_option",
    "text_answer",
    "csrf",
)


def _sanitize_value(value):
    if isinstance(value, dict):
        return sanitize_metadata(value)
    if isinstance(value, list):
        return [_sanitize_value(item) for item in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)


def sanitize_metadata(metadata):
    """Recursively strip sensitive keys from audit metadata."""
    if not isinstance(metadata, dict):
        return {}
    cleaned = {}
    for key, val in metadata.items():
        lowered = str(key).lower()
        if any(frag in lowered for frag in SENSITIVE_KEY_FRAGMENTS):
            continue
        cleaned[str(key)] = _sanitize_value(val)
    return cleaned


def extract_client_ip(request):
    if request is None:
        return None
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        return xff.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def audit_action(
    request,
    action,
    target_type,
    target_id=None,
    outcome="SUCCESS",
    metadata=None,
    target_label="",
    actor=None,
):
    """
    Create an AuditLog entry safely. Never raises or blocks the primary operation.
    Uses a savepoint when inside an atomic block so audit failures never poison
    an outer transaction.
    """
    try:
        from audit.models import AuditLog

        resolved_actor = actor
        if resolved_actor is None and request is not None:
            user = getattr(request, "user", None)
            if user is not None and getattr(user, "is_authenticated", False):
                resolved_actor = user

        actor_role = getattr(resolved_actor, "role", None) or "SYSTEM"
        ip_address = extract_client_ip(request)
        user_agent = (request.META.get("HTTP_USER_AGENT", "") if request else "")[:500]
        clean_meta = sanitize_metadata(metadata or {})

        with transaction.atomic():
            AuditLog.objects.create(
                actor=resolved_actor,
                actor_role=actor_role,
                action=action,
                target_type=target_type,
                target_id=str(target_id) if target_id is not None else None,
                target_label=str(target_label or "")[:300],
                outcome=outcome,
                metadata=clean_meta,
                ip_address=ip_address,
                user_agent=user_agent,
            )
    except Exception:
        logger.exception("Failed to write audit log entry for action=%s", action)
