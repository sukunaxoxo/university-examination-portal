"""
Examination lifecycle service: transition matrix, snapshot locking, notifications,
and expiry auto-transition.
"""
from decimal import Decimal

from django.apps import apps as django_apps
from django.db import transaction
from django.utils import timezone

from common.audit import audit_action
from common.exceptions import InvalidTransitionError
from examinations.models import ExamQuestion, ExamStatusHistory, Examination


ALLOWED_TRANSITIONS = {
    Examination.Status.DRAFT: {Examination.Status.SCHEDULED, Examination.Status.CANCELLED},
    Examination.Status.SCHEDULED: {Examination.Status.LIVE, Examination.Status.CANCELLED},
    Examination.Status.LIVE: {Examination.Status.COMPLETED, Examination.Status.CANCELLED},
    Examination.Status.COMPLETED: {Examination.Status.EVALUATED},
    Examination.Status.EVALUATED: {Examination.Status.PUBLISHED},
    Examination.Status.PUBLISHED: set(),
    Examination.Status.CANCELLED: set(),
}


def build_question_snapshot(question, marks):
    """
    Build frozen student-safe snapshot (NO is_correct, NO correct_text, NO explanation)
    plus separate internal answer_key dict for grading.
    """
    options = list(question.options.order_by("option_order"))
    snapshot = {
        "question_text": question.question_text,
        "question_type": question.question_type,
        "topic": question.topic,
        "marks": str(Decimal(marks)),
        "options": [
            {
                "id": str(opt.id),
                "text": opt.option_text,
                "option_order": opt.option_order,
            }
            for opt in options
        ],
    }
    answer_key = {
        "question_type": question.question_type,
        "topic": question.topic,
        "correct_option_ids": [str(opt.id) for opt in options if opt.is_correct],
        "correct_text": question.correct_text,
        "explanation": question.explanation,
        "options_map": {str(opt.id): opt.option_text for opt in options},
    }
    return snapshot, answer_key


class ExamLifecycleService:
    @staticmethod
    @transaction.atomic
    def lock_exam_questions(exam: Examination):
        """Freeze snapshots & answer keys on all ExamQuestion rows for this exam."""
        for eq in exam.exam_questions.select_related("original_question").prefetch_related(
            "original_question__options"
        ):
            if eq.original_question is not None:
                snapshot, answer_key = build_question_snapshot(eq.original_question, eq.marks)
                eq.question_snapshot = snapshot
                eq.answer_key = answer_key
                eq.save(update_fields=["question_snapshot", "answer_key"])

    @staticmethod
    @transaction.atomic
    def transition_status(
        exam: Examination,
        to_status: str,
        actor_name: str,
        note: str = "",
        extra_check=None,
        request=None,
        actor_user=None,
    ) -> Examination:
        allowed = ALLOWED_TRANSITIONS.get(exam.status, set())
        if to_status not in allowed:
            raise InvalidTransitionError(
                f"A {exam.status.lower()} examination cannot move to {to_status.lower()}."
            )

        if extra_check is not None:
            extra_check(exam)

        exam.status = to_status
        if to_status == Examination.Status.PUBLISHED:
            exam.published_at = timezone.now()
            exam.save(update_fields=["status", "published_at", "updated_at"])
        else:
            exam.save(update_fields=["status", "updated_at"])

        ExamStatusHistory.objects.create(
            examination=exam,
            status=to_status,
            actor=actor_name,
            note=note,
        )

        audit_action(
            request,
            f"exam.{to_status.lower()}",
            "Examination",
            target_id=exam.id,
            target_label=exam.title,
            actor=actor_user,
            metadata={"to_status": to_status},
        )
        return exam

    @staticmethod
    def notify_assigned_students(exam: Examination, notification_type: str, title: str, message: str, link: str):
        Notification = django_apps.get_model("notifications", "Notification")
        StudentProfile = django_apps.get_model("accounts", "StudentProfile")
        class_ids = list(exam.assignments.values_list("academic_class_id", flat=True))
        if not class_ids:
            return
        students = StudentProfile.objects.select_related("user").filter(
            academic_class_id__in=class_ids,
            user__status="ACTIVE",
        )
        Notification.objects.bulk_create(
            [
                Notification(
                    recipient=sp.user,
                    notification_type=notification_type,
                    title=title,
                    message=message,
                    target_url=link,
                )
                for sp in students
            ]
        )

    @staticmethod
    def sync_expired_examinations():
        """Transition LIVE examinations past end_at to COMPLETED and auto-submit overdue attempts."""
        now = timezone.now()
        from attempts.services import auto_submit_expired_attempts

        auto_submit_expired_attempts()

        expired_exams = list(Examination.objects.filter(status=Examination.Status.LIVE, end_at__lte=now))
        for exam in expired_exams:
            with transaction.atomic():
                locked = Examination.objects.select_for_update().get(pk=exam.pk)
                if locked.status != Examination.Status.LIVE:
                    continue
                locked.status = Examination.Status.COMPLETED
                locked.save(update_fields=["status", "updated_at"])
                ExamStatusHistory.objects.create(
                    examination=locked,
                    status=Examination.Status.COMPLETED,
                    actor="System",
                    note="Availability window ended.",
                )
                audit_action(
                    None,
                    "exam.completed",
                    "Examination",
                    target_id=locked.id,
                    target_label=locked.title,
                )
