"""
Attempt engine models: ExamAttempt, AttemptAnswer, and PracticeAttempt.
"""
import uuid

from django.db import models


class ExamAttempt(models.Model):
    class Status(models.TextChoices):
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        SUBMITTED = "SUBMITTED", "Submitted"
        AUTO_SUBMITTED = "AUTO_SUBMITTED", "Auto Submitted"
        EVALUATED = "EVALUATED", "Evaluated"
        ABANDONED = "ABANDONED", "Abandoned"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    examination = models.ForeignKey(
        "examinations.Examination",
        on_delete=models.CASCADE,
        related_name="attempts",
    )
    student = models.ForeignKey(
        "accounts.StudentProfile",
        on_delete=models.CASCADE,
        related_name="attempts",
    )
    attempt_number = models.PositiveSmallIntegerField(default=1)
    started_at = models.DateTimeField(auto_now_add=True)
    deadline_at = models.DateTimeField(db_index=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.IN_PROGRESS,
        db_index=True,
    )
    submission_source = models.CharField(max_length=20, null=True, blank=True)
    submit_request_id = models.CharField(max_length=64, null=True, blank=True)
    score = models.DecimalField(max_digits=7, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "attempts_exam_attempt"
        ordering = ["-started_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["examination", "student", "attempt_number"],
                name="attempts_unique_exam_student_number",
            )
        ]
        indexes = [
            models.Index(fields=["examination"], name="att_exam_idx"),
            models.Index(fields=["student"], name="att_student_idx"),
            models.Index(fields=["status"], name="att_status_idx"),
            models.Index(fields=["deadline_at"], name="att_deadline_idx"),
        ]


class AttemptAnswer(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    attempt = models.ForeignKey(
        ExamAttempt,
        on_delete=models.CASCADE,
        related_name="answers",
    )
    exam_question = models.ForeignKey(
        "examinations.ExamQuestion",
        on_delete=models.CASCADE,
        related_name="attempt_answers",
    )
    selected_option_ids = models.JSONField(default=list)
    text_answer = models.TextField(null=True, blank=True)
    is_marked_for_review = models.BooleanField(default=False)
    saved_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "attempts_attempt_answer"
        constraints = [
            models.UniqueConstraint(
                fields=["attempt", "exam_question"],
                name="attempts_unique_attempt_question",
            )
        ]
        indexes = [
            models.Index(fields=["attempt"], name="att_ans_attempt_idx"),
        ]


class PracticeAttempt(models.Model):
    class Status(models.TextChoices):
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        COMPLETED = "COMPLETED", "Completed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    quiz = models.ForeignKey(
        "question_bank.PracticeQuiz",
        on_delete=models.CASCADE,
        related_name="attempts",
    )
    student = models.ForeignKey(
        "accounts.StudentProfile",
        on_delete=models.CASCADE,
        related_name="practice_attempts",
    )
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    score = models.PositiveSmallIntegerField(null=True, blank=True)
    total_questions = models.PositiveSmallIntegerField(default=0)
    answers_json = models.JSONField(default=dict)
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.IN_PROGRESS,
        db_index=True,
    )

    class Meta:
        db_table = "attempts_practice_attempt"
        ordering = ["-started_at"]
        indexes = [
            models.Index(fields=["student"], name="att_pa_student_idx"),
            models.Index(fields=["quiz"], name="att_pa_quiz_idx"),
        ]
