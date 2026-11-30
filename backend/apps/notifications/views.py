"""
Notification serializer and views (student, faculty, and admin).
"""
from django.utils import timezone
from rest_framework import exceptions, generics, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsActiveUser
from common.serializers import UTCDateTimeField
from common.utils import is_safe_notification_link
from notifications.models import Notification


class NotificationSerializer(serializers.Serializer):
    def to_representation(self, instance: Notification):
        utc = UTCDateTimeField()
        link = instance.target_url
        if link and not is_safe_notification_link(link):
            link = None
        return {
            "id": str(instance.id),
            "type": instance.notification_type,
            "title": instance.title,
            "body": instance.message,
            "created_at": utc.to_representation(instance.created_at),
            "is_read": instance.read_at is not None,
            "link": link,
        }


class NotificationListView(generics.ListAPIView):
    permission_classes = [IsActiveUser]
    serializer_class = NotificationSerializer
    required_role = None

    def get_queryset(self):
        if self.required_role and self.request.user.role != self.required_role:
            raise exceptions.PermissionDenied("You do not have permission to access these notifications.")
        return Notification.objects.filter(recipient=self.request.user).order_by("-created_at")


class NotificationMarkReadView(APIView):
    permission_classes = [IsActiveUser]
    required_role = None

    def post(self, request, pk):
        if self.required_role and request.user.role != self.required_role:
            raise exceptions.PermissionDenied("You do not have permission to access these notifications.")
        notif = Notification.objects.filter(pk=pk, recipient=request.user).first()
        if notif is None:
            raise exceptions.NotFound("Notification not found.")
        if notif.read_at is None:
            notif.read_at = timezone.now()
            notif.save(update_fields=["read_at"])
        return Response({"detail": "ok"})


class NotificationMarkAllReadView(APIView):
    permission_classes = [IsActiveUser]
    required_role = None

    def post(self, request):
        if self.required_role and request.user.role != self.required_role:
            raise exceptions.PermissionDenied("You do not have permission to access these notifications.")
        Notification.objects.filter(recipient=request.user, read_at__isnull=True).update(
            read_at=timezone.now()
        )
        return Response({"detail": "ok"})
