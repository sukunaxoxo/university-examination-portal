"""
Serializers for Announcements (Public, Faculty, and Admin).
"""
from django.utils import timezone
from rest_framework import serializers

from academics.models import FacultyAssignment
from announcements.models import Announcement
from common.serializers import UTCDateTimeField, UTCModelSerializer


class AnnouncementSerializer(UTCModelSerializer):
    author = serializers.SerializerMethodField()
    visible_from = UTCDateTimeField(required=False)
    visible_until = UTCDateTimeField(required=False, allow_null=True)

    class Meta:
        model = Announcement
        fields = [
            "id",
            "title",
            "summary",
            "body",
            "category",
            "priority",
            "status",
            "audience",
            "audience_class_ids",
            "visible_from",
            "visible_until",
            "published_at",
            "author",
            "attachments",
            "updated_at",
        ]
        read_only_fields = ["id", "published_at", "author", "attachments", "updated_at"]

    def get_author(self, obj):
        return {
            "id": str(obj.author_id),
            "full_name": obj.author.full_name,
            "role": obj.author.role,
        }

    def validate(self, attrs):
        if "visible_from" not in attrs and self.instance is None:
            attrs["visible_from"] = timezone.now()
        vf = attrs.get("visible_from") or (self.instance.visible_from if self.instance else None)
        vu = attrs.get("visible_until") if "visible_until" in attrs else (
            self.instance.visible_until if self.instance else None
        )
        if vf and vu and vu <= vf:
            raise serializers.ValidationError({"visible_until": ["visible_until must be after visible_from."]})
        if "audience_class_ids" in attrs:
            attrs["audience_class_ids"] = [str(cid) for cid in (attrs["audience_class_ids"] or [])]
        return attrs


class FacultyAnnouncementSerializer(AnnouncementSerializer):
    class Meta(AnnouncementSerializer.Meta):
        fields = AnnouncementSerializer.Meta.fields

    def validate(self, attrs):
        attrs = super().validate(attrs)
        request = self.context.get("request")
        audience = attrs.get("audience") or (self.instance.audience if self.instance else None)
        class_ids = (
            attrs.get("audience_class_ids")
            if "audience_class_ids" in attrs
            else (self.instance.audience_class_ids if self.instance else [])
        )
        if audience != Announcement.Audience.CLASSES:
            raise serializers.ValidationError(
                {"audience": ["Faculty announcements must target CLASSES."]}
            )
        if not class_ids:
            raise serializers.ValidationError(
                {"audience_class_ids": ["Choose at least one of your assigned classes."]}
            )
        if request:
            allowed_classes = {
                str(cid)
                for cid in FacultyAssignment.objects.filter(
                    faculty_id=request.user.id, is_active=True
                ).values_list("academic_class_id", flat=True)
            }
            if any(str(cid) not in allowed_classes for cid in class_ids):
                raise serializers.ValidationError(
                    {"audience_class_ids": ["You can only target classes assigned to you."]}
                )
        return attrs
