"""
Announcement models.
"""
import uuid

from django.conf import settings
from django.db import models


class Announcement(models.Model):
    class Category(models.TextChoices):
        EXAMINATION = "EXAMINATION", "Examination"
        ACADEMIC = "ACADEMIC", "Academic"
        RESULTS = "RESULTS", "Results"
        GENERAL = "GENERAL", "General"
        SYSTEM = "SYSTEM", "System"

    class Priority(models.TextChoices):
        NORMAL = "NORMAL", "Normal"
        IMPORTANT = "IMPORTANT", "Important"
        URGENT = "URGENT", "Urgent"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PUBLISHED = "PUBLISHED", "Published"
        ARCHIVED = "ARCHIVED", "Archived"

    class Audience(models.TextChoices):
        ALL = "ALL", "All"
        STUDENTS = "STUDENTS", "Students"
        FACULTY = "FACULTY", "Faculty"
        CLASSES = "CLASSES", "Classes"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=300)
    summary = models.CharField(max_length=500)
    body = models.TextField()
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.GENERAL)
    priority = models.CharField(max_length=15, choices=Priority.choices, default=Priority.NORMAL)
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    audience = models.CharField(max_length=15, choices=Audience.choices, default=Audience.ALL)
    audience_class_ids = models.JSONField(default=list)
    attachments = models.JSONField(default=list)
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="announcements",
    )
    visible_from = models.DateTimeField()
    visible_until = models.DateTimeField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "announcements_announcement"
        ordering = ["-published_at", "-updated_at"]
        indexes = [
            models.Index(fields=["status"], name="ann_status_idx"),
            models.Index(fields=["audience"], name="ann_audience_idx"),
            models.Index(fields=["visible_from", "visible_until"], name="ann_window_idx"),
        ]
