"""
Shared serializer primitives: UTC ISO-8601 DateTimeField, UTCModelSerializer, RefSerializer.
"""
import datetime

from django.db import models
from rest_framework import serializers


class UTCDateTimeField(serializers.DateTimeField):
    """Serialize datetimes strictly as UTC ISO 8601 with trailing 'Z'."""

    def to_representation(self, value):
        if value is None:
            return None
        if isinstance(value, datetime.datetime):
            if value.tzinfo is None:
                value = value.replace(tzinfo=datetime.timezone.utc)
            else:
                value = value.astimezone(datetime.timezone.utc)
            return value.isoformat().replace("+00:00", "Z")
        return super().to_representation(value)


class UTCModelSerializer(serializers.ModelSerializer):
    """ModelSerializer that formats every DateTimeField in UTC with 'Z' suffix."""

    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.DateTimeField: UTCDateTimeField,
    }


class RefSerializer(serializers.Serializer):
    """Compact {id, name, code?} reference matching Frontend Ref type."""

    id = serializers.UUIDField(read_only=True)
    name = serializers.CharField(read_only=True)
    code = serializers.CharField(read_only=True, required=False)


def to_ref(obj, include_code=True):
    if obj is None:
        return None
    data = {"id": str(obj.pk), "name": obj.name}
    if include_code and hasattr(obj, "code"):
        data["code"] = obj.code
    return data
