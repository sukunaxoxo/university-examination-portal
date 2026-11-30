"""
Question bank and practice quiz models.
"""
import uuid

from django.db import models


class Question(models.Model):
    class Difficulty(models.TextChoices):
        EASY = "EASY", "Easy"
        MEDIUM = "MEDIUM", "Medium"
        HARD = "HARD", "Hard"

    class QuestionType(models.TextChoices):
        SINGLE_CHOICE = "SINGLE_CHOICE", "Single Choice"
        MULTIPLE_CHOICE = "MULTIPLE_CHOICE", "Multiple Choice"
        TRUE_FALSE = "TRUE_FALSE", "True / False"
        SHORT_ANSWER = "SHORT_ANSWER", "Short Answer"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        "accounts.FacultyProfile",
        on_delete=models.CASCADE,
        related_name="questions",
    )
    subject = models.ForeignKey(
        "academics.Subject",
        on_delete=models.PROTECT,
        related_name="questions",
    )
    topic = models.CharField(max_length=200, db_index=True)
    difficulty = models.CharField(max_length=10, choices=Difficulty.choices, db_index=True)
    question_type = models.CharField(max_length=20, choices=QuestionType.choices, db_index=True)
    question_text = models.TextField()
    explanation = models.TextField(null=True, blank=True)
    correct_text = models.TextField(null=True, blank=True)
    default_marks = models.DecimalField(max_digits=5, decimal_places=2, default=1)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "question_bank_question"
        ordering = ["-updated_at"]
        indexes = [
            models.Index(fields=["owner"], name="qb_question_owner_idx"),
            models.Index(fields=["subject"], name="qb_question_subject_idx"),
            models.Index(fields=["difficulty"], name="qb_question_diff_idx"),
            models.Index(fields=["question_type"], name="qb_question_type_idx"),
            models.Index(fields=["is_active"], name="qb_question_active_idx"),
        ]

    def __str__(self):
        return f"[{self.question_type}] {self.question_text[:60]}"


class QuestionOption(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    question = models.ForeignKey(
        Question,
        on_delete=models.CASCADE,
        related_name="options",
    )
    option_text = models.TextField()
    option_order = models.PositiveSmallIntegerField()
    is_correct = models.BooleanField(default=False)

    class Meta:
        db_table = "question_bank_question_option"
        ordering = ["option_order"]
        constraints = [
            models.UniqueConstraint(
                fields=["question", "option_order"],
                name="qb_unique_question_option_order",
            )
        ]

    def __str__(self):
        return f"Option {self.option_order}: {self.option_text[:40]}"


class PracticeQuiz(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        ACTIVE = "ACTIVE", "Active"
        ARCHIVED = "ARCHIVED", "Archived"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    creator = models.ForeignKey(
        "accounts.FacultyProfile",
        on_delete=models.CASCADE,
        related_name="practice_quizzes",
    )
    title = models.CharField(max_length=300)
    description = models.TextField(blank=True, default="")
    topic = models.CharField(max_length=200)
    subject = models.ForeignKey(
        "academics.Subject",
        on_delete=models.PROTECT,
        related_name="practice_quizzes",
    )
    difficulty = models.CharField(
        max_length=10,
        choices=Question.Difficulty.choices,
        default=Question.Difficulty.MEDIUM,
    )
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    instant_feedback = models.BooleanField(default=True)
    show_explanations = models.BooleanField(default=True)
    attempt_count = models.PositiveIntegerField(default=0)
    average_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "question_bank_practice_quiz"
        ordering = ["-updated_at"]
        indexes = [
            models.Index(fields=["creator"], name="qb_quiz_creator_idx"),
            models.Index(fields=["subject"], name="qb_quiz_subject_idx"),
            models.Index(fields=["status"], name="qb_quiz_status_idx"),
        ]


class PracticeQuizQuestion(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    quiz = models.ForeignKey(
        PracticeQuiz,
        on_delete=models.CASCADE,
        related_name="quiz_questions",
    )
    question = models.ForeignKey(
        Question,
        on_delete=models.PROTECT,
        related_name="practice_quiz_questions",
    )
    order = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "question_bank_practice_quiz_question"
        ordering = ["order"]
        constraints = [
            models.UniqueConstraint(
                fields=["quiz", "order"],
                name="qb_unique_quiz_question_order",
            )
        ]
