"""
Serializers for Admin AuditLog read-only API.
"""
from rest_framework import serializers

from audit.models import AuditLog
from common.serializers import UTCModelSerializer


class AuditLogSerializer(UTCModelSerializer):
    timestamp = serializers.SerializerMethodField()
    actor = serializers.SerializerMethodField()
    target_label = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "timestamp",
            "actor",
            "actor_role",
            "action",
            "target_type",
            "target_label",
            "outcome",
            "ip_address",
            "metadata",
        ]
        read_only_fields = fields

    def get_timestamp(self, obj):
        from common.serializers import UTCDateTimeField

        return UTCDateTimeField().to_representation(obj.created_at)

    def get_actor(self, obj):
        if obj.actor is None:
            return {"id": "system", "full_name": "System"}
        return {"id": str(obj.actor.id), "full_name": obj.actor.full_name}

    def get_target_label(self, obj):
        return obj.target_label or obj.target_id or ""
