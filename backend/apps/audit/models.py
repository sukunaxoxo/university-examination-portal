"""
Audit models for tracking system actions.
"""
import uuid

from django.conf import settings
from django.db import models


class AuditLog(models.Model):
    """
    Append-only log of important state-changing actions in the system.
    
    Records actor, action, target, outcome, and contextual metadata for security
    auditing and compliance. Sensitive data is stripped before storage.
    """

    class Outcome(models.TextChoices):
        SUCCESS = "SUCCESS", "Success"
        DENIED = "DENIED", "Denied"
        FAILED = "FAILED", "Failed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
        help_text="User who performed the action (nullable if system action or deleted user)",
    )
    actor_role = models.CharField(
        max_length=20,
        blank=True,
        help_text="Snapshot of actor's role at time of action",
    )
    action = models.CharField(
        max_length=100,
        db_index=True,
        help_text="Action performed (e.g., 'LOGIN', 'EXAM_PUBLISH', 'RESULT_PUBLISH')",
    )
    target_type = models.CharField(
        max_length=100,
        db_index=True,
        blank=True,
        help_text="Type of target object (e.g., 'Examination', 'User', 'Result')",
    )
    target_id = models.CharField(
        max_length=36,
        null=True,
        blank=True,
        help_text="ID of the target object",
    )
    target_label = models.CharField(
        max_length=300,
        blank=True,
        default="",
        help_text="Human-readable label of the target object",
    )
    outcome = models.CharField(
        max_length=10,
        choices=Outcome.choices,
        help_text="Result of the action",
    )
    metadata = models.JSONField(
        default=dict,
        blank=True,
        help_text="Additional context data (sensitive fields stripped)",
    )
    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True,
        help_text="IP address of the request",
    )
    user_agent = models.CharField(
        max_length=500,
        blank=True,
        help_text="User agent string from the request",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "audit_auditlog"
        verbose_name = "Audit Log"
        verbose_name_plural = "Audit Logs"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["action"], name="audit_log_action_idx"),
            models.Index(fields=["target_type"], name="audit_log_target_type_idx"),
            models.Index(fields=["created_at"], name="audit_log_created_at_idx"),
            models.Index(
                fields=["action", "created_at"], name="audit_log_action_time_idx"
            ),
        ]

    def __str__(self):
        actor_str = self.actor.username if self.actor else "SYSTEM"
        return f"{actor_str} - {self.action} - {self.outcome} - {self.created_at}"

    def __repr__(self):
        return (
            f"<AuditLog id={self.id} action={self.action} "
            f"outcome={self.outcome} created_at={self.created_at}>"
        )
