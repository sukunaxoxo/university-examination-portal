"""
Common models — InstitutionSettings singleton.
"""
from django.conf import settings
from django.db import models


class InstitutionSettings(models.Model):
    """Singleton institutional configuration model (id=1)."""

    institution_name = models.CharField(max_length=200, default="Northfield University")
    display_name = models.CharField(max_length=200, default="University Examination Portal")
    academic_year = models.CharField(max_length=20, default="2026-2027")
    timezone = models.CharField(max_length=50, default="Asia/Kolkata")
    default_duration_minutes = models.PositiveIntegerField(default=90)
    default_attempt_limit = models.PositiveSmallIntegerField(default=1)
    default_shuffle_questions = models.BooleanField(default=False)
    default_negative_marking = models.BooleanField(default=False)
    default_result_release = models.CharField(
        max_length=20,
        choices=[("MANUAL", "Manual"), ("AFTER_EVALUATION", "After evaluation")],
        default="MANUAL",
    )
    default_answer_review = models.CharField(
        max_length=20,
        choices=[("NONE", "None"), ("AFTER_PUBLICATION", "After publication")],
        default="NONE",
    )
    password_min_length = models.PositiveSmallIntegerField(default=8)
    password_requires_symbol = models.BooleanField(default=False)
    session_access_minutes = models.PositiveSmallIntegerField(default=10)
    session_refresh_days = models.PositiveSmallIntegerField(default=7)
    notify_on_result_publish = models.BooleanField(default=True)
    notify_on_schedule_change = models.BooleanField(default=True)
    maintenance_banner_enabled = models.BooleanField(default=False)
    maintenance_message = models.TextField(blank=True, default="")
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="settings_updates",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "common_institution_settings"
        verbose_name = "Institution Settings"
        verbose_name_plural = "Institution Settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def get_solo(cls):
        default_name = getattr(settings, "UNIVERSITY_NAME", "University Examination Portal")
        obj, _ = cls.objects.get_or_create(
            pk=1,
            defaults={"institution_name": default_name},
        )
        return obj

    def __str__(self):
        return f"{self.institution_name} ({self.academic_year})"
