"""
Evaluation result models.
"""
import uuid

from django.db import models


class Result(models.Model):
    class PublicationStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PUBLISHED = "PUBLISHED", "Published"
        WITHHELD = "WITHHELD", "Withheld"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    attempt = models.OneToOneField(
        "attempts.ExamAttempt",
        on_delete=models.CASCADE,
        related_name="result",
    )
    score = models.DecimalField(max_digits=7, decimal_places=2)
    maximum_marks = models.DecimalField(max_digits=7, decimal_places=2)
    percentage = models.DecimalField(max_digits=5, decimal_places=2)
    grade = models.CharField(max_length=5, null=True, blank=True)
    correct_count = models.PositiveSmallIntegerField(default=0)
    incorrect_count = models.PositiveSmallIntegerField(default=0)
    unanswered_count = models.PositiveSmallIntegerField(default=0)
    publication_status = models.CharField(
        max_length=15,
        choices=PublicationStatus.choices,
        default=PublicationStatus.PENDING,
        db_index=True,
    )
    published_at = models.DateTimeField(null=True, blank=True)
    faculty_remarks = models.TextField(null=True, blank=True)
    topic_breakdown = models.JSONField(default=list)
    review_data = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "results_result"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["publication_status"], name="res_pub_status_idx"),
        ]
