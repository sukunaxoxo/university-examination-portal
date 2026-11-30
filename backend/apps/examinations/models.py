"""
Examination lifecycle, snapshot questions, class assignments, and status history models.
"""
import uuid

from django.db import models


class Examination(models.Model):
    class ExamType(models.TextChoices):
        INTERNAL = "INTERNAL", "Internal"
        MIDTERM = "MIDTERM", "Midterm"
        END_SEMESTER = "END_SEMESTER", "End Semester"
        QUIZ = "QUIZ", "Quiz"
        PRACTICAL = "PRACTICAL", "Practical"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        SCHEDULED = "SCHEDULED", "Scheduled"
        LIVE = "LIVE", "Live"
        COMPLETED = "COMPLETED", "Completed"
        EVALUATED = "EVALUATED", "Evaluated"
        PUBLISHED = "PUBLISHED", "Published"
        CANCELLED = "CANCELLED", "Cancelled"

    class ResultRelease(models.TextChoices):
        MANUAL = "MANUAL", "Manual"
        AFTER_EVALUATION = "AFTER_EVALUATION", "After Evaluation"

    class AnswerReview(models.TextChoices):
        NONE = "NONE", "None"
        AFTER_PUBLICATION = "AFTER_PUBLICATION", "After Publication"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=300)
    description = models.TextField(blank=True, default="")
    creator = models.ForeignKey(
        "accounts.FacultyProfile",
        on_delete=models.PROTECT,
        related_name="examinations",
    )
    subject = models.ForeignKey(
        "academics.Subject",
        on_delete=models.PROTECT,
        related_name="examinations",
    )
    exam_type = models.CharField(max_length=20, choices=ExamType.choices)
    duration_minutes = models.PositiveIntegerField()
    start_at = models.DateTimeField()
    end_at = models.DateTimeField()
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    total_marks = models.DecimalField(max_digits=7, decimal_places=2, default=0)
    shuffle_questions = models.BooleanField(default=False)
    shuffle_options = models.BooleanField(default=False)
    negative_marking = models.BooleanField(default=False)
    negative_mark_value = models.DecimalField(max_digits=4, decimal_places=2, default=0)
    attempt_limit = models.PositiveSmallIntegerField(default=1)
    instructions = models.TextField(blank=True, default="")
    result_release = models.CharField(
        max_length=20,
        choices=ResultRelease.choices,
        default=ResultRelease.MANUAL,
    )
    answer_review = models.CharField(
        max_length=20,
        choices=AnswerReview.choices,
        default=AnswerReview.NONE,
    )
    autosave_seconds = models.PositiveSmallIntegerField(default=30)
    late_submission = models.BooleanField(default=False)
    pass_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=35)
    academic_year = models.CharField(max_length=20)
    semester = models.PositiveSmallIntegerField()
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "examinations_examination"
        ordering = ["-start_at"]
        indexes = [
            models.Index(fields=["creator"], name="exam_creator_idx"),
            models.Index(fields=["subject"], name="exam_subject_idx"),
            models.Index(fields=["status"], name="exam_status_idx"),
            models.Index(fields=["start_at", "end_at"], name="exam_window_idx"),
        ]

    def __str__(self):
        return f"{self.title} ({self.status})"


class ExamStatusHistory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    examination = models.ForeignKey(
        Examination,
        on_delete=models.CASCADE,
        related_name="history",
    )
    status = models.CharField(max_length=20)
    actor = models.CharField(max_length=200)
    note = models.TextField(blank=True, default="")
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "examinations_status_history"
        ordering = ["at"]
        indexes = [
            models.Index(fields=["examination", "at"], name="exam_hist_exam_at_idx"),
        ]


class ExamQuestion(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    examination = models.ForeignKey(
        Examination,
        on_delete=models.CASCADE,
        related_name="exam_questions",
    )
    original_question = models.ForeignKey(
        "question_bank.Question",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="exam_questions",
    )
    question_snapshot = models.JSONField(default=dict)
    # Frozen answer key stored separately from student-visible question_snapshot
    answer_key = models.JSONField(default=dict)
    marks = models.DecimalField(max_digits=5, decimal_places=2)
    question_order = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "examinations_exam_question"
        ordering = ["question_order"]
        constraints = [
            models.UniqueConstraint(
                fields=["examination", "question_order"],
                name="exam_unique_question_order",
            )
        ]
        indexes = [
            models.Index(fields=["examination"], name="exam_q_exam_idx"),
            models.Index(fields=["original_question"], name="exam_q_orig_idx"),
        ]


class ExamAssignment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    examination = models.ForeignKey(
        Examination,
        on_delete=models.CASCADE,
        related_name="assignments",
    )
    academic_class = models.ForeignKey(
        "academics.AcademicClass",
        on_delete=models.PROTECT,
        related_name="exam_assignments",
    )
    academic_year = models.CharField(max_length=20)
    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "examinations_exam_assignment"
        constraints = [
            models.UniqueConstraint(
                fields=["examination", "academic_class"],
                name="exam_unique_class_assignment",
            )
        ]
        indexes = [
            models.Index(fields=["examination"], name="exam_assign_exam_idx"),
            models.Index(fields=["academic_class"], name="exam_assign_cls_idx"),
        ]
