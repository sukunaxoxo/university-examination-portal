"""
Shared validation, query-parameter parsing, link safety, and grading utilities.
"""
import re
from urllib.parse import urlparse

from django.utils.dateparse import parse_date, parse_datetime
from rest_framework import exceptions


UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)


def validate_enum_param(value, allowed, param_name):
    """Validate query parameter against allowed values; ignore empty or 'ALL'."""
    if value is None or value == "" or value == "ALL":
        return None
    if value not in allowed:
        raise exceptions.ValidationError({param_name: [f"Invalid value '{value}'."]})
    return value


def validate_uuid_param(value, param_name):
    if value is None or value == "" or value == "ALL":
        return None
    if not UUID_RE.match(str(value)):
        raise exceptions.ValidationError({param_name: [f"Invalid UUID for '{param_name}'."]})
    return str(value)


def validate_int_param(value, param_name, min_val=None, max_val=None):
    if value is None or value == "" or value == "ALL":
        return None
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        raise exceptions.ValidationError({param_name: [f"'{param_name}' must be an integer."]})
    if min_val is not None and parsed < min_val:
        raise exceptions.ValidationError({param_name: [f"'{param_name}' must be >= {min_val}."]})
    if max_val is not None and parsed > max_val:
        raise exceptions.ValidationError({param_name: [f"'{param_name}' must be <= {max_val}."]})
    return parsed


def validate_date_param(value, param_name):
    if value is None or value == "":
        return None
    dt = parse_datetime(str(value))
    if dt is not None:
        return dt
    d = parse_date(str(value))
    if d is not None:
        return d
    raise exceptions.ValidationError({param_name: [f"Invalid date format for '{param_name}'."]})


def validate_ordering_param(value, allowed, default):
    if not value:
        return default
    if value not in allowed:
        raise exceptions.ValidationError({"ordering": [f"Invalid ordering '{value}'."]})
    return value


def is_safe_notification_link(link):
    """Allow relative paths starting with '/' (not '//') or http(s) URLs with valid host."""
    if link is None or link == "":
        return True
    if not isinstance(link, str):
        return False
    if link.startswith("/") and not link.startswith("//"):
        return not any(ch in link for ch in ("\r", "\n"))
    parsed = urlparse(link)
    return parsed.scheme in ("http", "https") and bool(parsed.netloc)


def grade_for_percentage(pct):
    """Matches Frontend gradeFor(pct) scale."""
    val = float(pct)
    if val >= 90:
        return "O"
    if val >= 80:
        return "A+"
    if val >= 70:
        return "A"
    if val >= 60:
        return "B+"
    if val >= 50:
        return "B"
    if val >= 40:
        return "C"
    return "F"
