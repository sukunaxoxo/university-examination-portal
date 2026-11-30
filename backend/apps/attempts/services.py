"""
Attempt evaluation and expiry auto-submit services.
Uses Decimal exclusively in the scoring path (no floats).
"""
from decimal import Decimal, ROUND_HALF_UP

from django.db import transaction
from django.utils import timezone

from attempts.models import AttemptAnswer, ExamAttempt
from common.audit import audit_action
from common.utils import grade_for_percentage
from results.models import Result


def _decimal_grade(percentage: Decimal) -> str:
    return grade_for_percentage(percentage)


class EvaluationService:
    @staticmethod
    @transaction.atomic
    def evaluate_attempt(attempt: ExamAttempt) -> Result:
        """
        Grade an ExamAttempt deterministically from frozen ExamQuestion snapshots
        using Decimal arithmetic only, and create a Result with PENDING publication_status.
        """
        locked_attempt = (
            ExamAttempt.objects.select_for_update()
            .select_related("examination", "student")
            .get(pk=attempt.pk)
        )
        existing = Result.objects.filter(attempt=locked_attempt).first()
        if existing is not None:
            return existing

        exam = locked_attempt.examination
        exam_questions = list(exam.exam_questions.order_by("question_order"))
        answers_by_eq = {
            ans.exam_question_id: ans
            for ans in AttemptAnswer.objects.filter(attempt=locked_attempt)
        }

        total_score = Decimal("0.00")
        maximum_marks = Decimal("0.00")
        correct_count = 0
        incorrect_count = 0
        unanswered_count = 0
        topic_stats = {}
        review_data = []

        neg_enabled = bool(exam.negative_marking)
        neg_value = Decimal(exam.negative_mark_value or 0)

        for eq in exam_questions:
            q_marks = Decimal(eq.marks)
            maximum_marks += q_marks

            snapshot = eq.question_snapshot or {}
            key = eq.answer_key or {}
            qtype = key.get("question_type") or snapshot.get("question_type", "SINGLE_CHOICE")
            topic = key.get("topic") or snapshot.get("topic") or "General"
            options_map = key.get("options_map") or {
                str(o["id"]): o.get("text", "") for o in snapshot.get("options", [])
            }
            correct_ids = [str(cid) for cid in key.get("correct_option_ids", [])]
            correct_text = key.get("correct_text") or ""

            ans = answers_by_eq.get(eq.id)
            selected_ids = [str(sid) for sid in (ans.selected_option_ids if ans else [])]
            text_ans = (ans.text_answer or "") if ans else ""

            if qtype == "SHORT_ANSWER":
                is_blank = not text_ans.strip()
            else:
                is_blank = len(selected_ids) == 0

            is_correct = False
            awarded = Decimal("0.00")

            if is_blank:
                unanswered_count += 1
            else:
                if qtype == "SHORT_ANSWER":
                    is_correct = text_ans.strip().lower() == correct_text.strip().lower()
                else:
                    is_correct = set(selected_ids) == set(correct_ids)

                if is_correct:
                    correct_count += 1
                    awarded = q_marks
                else:
                    incorrect_count += 1
                    if neg_enabled:
                        awarded = -neg_value
                    else:
                        awarded = Decimal("0.00")

            total_score += awarded

            t_entry = topic_stats.setdefault(topic, {"got": Decimal("0.00"), "max": Decimal("0.00")})
            t_entry["max"] += q_marks
            if is_correct:
                t_entry["got"] += q_marks

            your_answer_label = (
                "Not answered"
                if is_blank
                else (
                    text_ans.strip()
                    if qtype == "SHORT_ANSWER"
                    else ", ".join(options_map.get(oid, oid) for oid in selected_ids)
                )
            )
            correct_answer_label = (
                correct_text
                if qtype == "SHORT_ANSWER"
                else ", ".join(options_map.get(oid, oid) for oid in correct_ids)
            )
            review_data.append(
                {
                    "question_text": snapshot.get("question_text", ""),
                    "your_answer": your_answer_label,
                    "correct_answer": correct_answer_label,
                    "is_correct": is_correct,
                    "marks": float(q_marks),
                    "awarded": float(awarded),
                }
            )

        if maximum_marks > Decimal("0.00"):
            percentage = ((total_score / maximum_marks) * Decimal("100")).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
        else:
            percentage = Decimal("0.00")

        topic_breakdown = [
            {
                "topic": t_name,
                "got": float(vals["got"]),
                "max": float(vals["max"]),
                "percentage": int(
                    ((vals["got"] / vals["max"]) * Decimal("100")).quantize(
                        Decimal("1"), rounding=ROUND_HALF_UP
                    )
                )
                if vals["max"] > Decimal("0.00")
                else 0,
            }
            for t_name, vals in topic_stats.items()
        ]

        result = Result.objects.create(
            attempt=locked_attempt,
            score=total_score,
            maximum_marks=maximum_marks,
            percentage=percentage,
            grade=_decimal_grade(percentage),
            correct_count=correct_count,
            incorrect_count=incorrect_count,
            unanswered_count=unanswered_count,
            publication_status=Result.PublicationStatus.PENDING,
            topic_breakdown=topic_breakdown,
            review_data=review_data,
        )
        locked_attempt.score = total_score
        locked_attempt.save(update_fields=["score", "updated_at"])
        return result


def auto_submit_expired_attempts():
    """Find IN_PROGRESS attempts past deadline_at, auto-submit and evaluate them."""
    now = timezone.now()
    expired_ids = list(
        ExamAttempt.objects.filter(
            status=ExamAttempt.Status.IN_PROGRESS,
            deadline_at__lte=now,
        ).values_list("id", flat=True)
    )
    for att_id in expired_ids:
        with transaction.atomic():
            attempt = (
                ExamAttempt.objects.select_for_update()
                .select_related("examination", "student__user")
                .get(pk=att_id)
            )
            if attempt.status != ExamAttempt.Status.IN_PROGRESS:
                continue
            attempt.status = ExamAttempt.Status.AUTO_SUBMITTED
            attempt.submitted_at = attempt.deadline_at
            attempt.submission_source = "AUTO"
            attempt.save(update_fields=["status", "submitted_at", "submission_source", "updated_at"])
            EvaluationService.evaluate_attempt(attempt)
            audit_action(
                None,
                "attempt.auto_submit",
                "Attempt",
                target_id=attempt.id,
                target_label=attempt.examination.title,
                actor=attempt.student.user,
            )
