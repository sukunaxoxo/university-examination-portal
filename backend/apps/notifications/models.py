"""
In-app Notification models.
"""
import uuid

from django.conf import settings
from django.db import models


class Notification(models.Model):
    class Type(models.TextChoices):
        EXAM_SCHEDULED = "EXAM_SCHEDULED", "Exam Scheduled"
        EXAM_CHANGED = "EXAM_CHANGED", "Exam Changed"
        RESULT_PUBLISHED = "RESULT_PUBLISHED", "Result Published"
        ANNOUNCEMENT = "ANNOUNCEMENT", "Announcement"
        ACCOUNT_NOTICE = "ACCOUNT_NOTICE", "Account Notice"
        SUBMISSION = "SUBMISSION", "Submission"
        RESULT_WORKFLOW = "RESULT_WORKFLOW", "Result Workflow"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    notification_type = models.CharField(max_length=25, choices=Type.choices)
    title = models.CharField(max_length=300)
    message = models.TextField()
    target_url = models.CharField(max_length=500, null=True, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "notifications_notification"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["recipient", "created_at"], name="notif_recip_created_idx"),
            models.Index(fields=["recipient", "read_at"], name="notif_recip_read_idx"),
        ]
