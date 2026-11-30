"""
Serializers for student examinations, attempts, answer saving, and practice quizzes.
"""
import random

from django.utils import timezone
from rest_framework import serializers

from attempts.models import AttemptAnswer, ExamAttempt, PracticeAttempt
from common.serializers import UTCDateTimeField, to_ref
from examinations.models import Examination
from question_bank.models import PracticeQuiz


def compute_student_exam_state(exam: Examination, latest_attempt: ExamAttempt | None) -> str:
    if exam.status == Examination.Status.CANCELLED:
        return "CANCELLED"
    if latest_attempt and latest_attempt.status == ExamAttempt.Status.IN_PROGRESS:
        return "IN_PROGRESS"
    if exam.status == Examination.Status.LIVE:
        if latest_attempt is not None:
            return "COMPLETED"
        return "AVAILABLE"
    if exam.status == Examination.Status.SCHEDULED:
        return "UPCOMING"
    return exam.status


class StudentExamSerializer(serializers.Serializer):
    def to_representation(self, instance: Examination):
        attempts_map = self.context.get("attempts_map", {})
        latest_attempt = attempts_map.get(instance.id)
        utc = UTCDateTimeField()
        return {
            "id": str(instance.id),
            "title": instance.title,
            "subject": to_ref(instance.subject),
            "exam_type": instance.exam_type,
            "start_at": utc.to_representation(instance.start_at),
            "end_at": utc.to_representation(instance.end_at),
            "duration_minutes": instance.duration_minutes,
            "total_marks": float(instance.total_marks),
            "question_count": instance.exam_questions.count(),
            "status": instance.status,
            "student_state": compute_student_exam_state(instance, latest_attempt),
            "classes": [
                to_ref(a.academic_class, include_code=False)
                for a in instance.assignments.select_related("academic_class").all()
            ],
            "instructions": instance.instructions,
            "attempt": (
                {
                    "id": str(latest_attempt.id),
                    "status": latest_attempt.status,
                    "started_at": utc.to_representation(latest_attempt.started_at),
                    "submitted_at": utc.to_representation(latest_attempt.submitted_at),
                }
                if latest_attempt
                else None
            ),
        }


class StudentAttemptSerializer(serializers.Serializer):
    """
    Student-facing attempt serializer.
    STRICTLY excludes is_correct, correct_option_ids, correct_text, answer_key, explanation.
    """

    def to_representation(self, attempt: ExamAttempt):
        utc = UTCDateTimeField()
        exam = attempt.examination
        answers_by_eq = {
            ans.exam_question_id: ans
            for ans in AttemptAnswer.objects.filter(attempt=attempt)
        }
        eq_list = list(exam.exam_questions.order_by("question_order"))
        rng = random.Random(str(attempt.id))
        if exam.shuffle_questions:
            rng.shuffle(eq_list)

        questions_payload = []
        for idx, eq in enumerate(eq_list, start=1):
            snap = eq.question_snapshot or {}
            opts = [
                {"id": str(o["id"]), "text": o["text"]}
                for o in snap.get("options", [])
            ]
            if exam.shuffle_options and opts:
                opt_rng = random.Random(f"{attempt.id}:{eq.id}")
                opt_rng.shuffle(opts)
            ans = answers_by_eq.get(eq.id)
            questions_payload.append(
                {
                    "id": str(eq.id),
                    "order": idx if exam.shuffle_questions else eq.question_order,
                    "question_type": snap.get("question_type", "SINGLE_CHOICE"),
                    "question_text": snap.get("question_text", ""),
                    "marks": float(eq.marks),
                    "options": opts,
                    "answer": (
                        {
                            "selected_option_ids": [str(x) for x in (ans.selected_option_ids or [])],
                            "text_answer": ans.text_answer,
                        }
                        if ans is not None
                        else None
                    ),
                    "is_marked_for_review": bool(ans.is_marked_for_review) if ans else False,
                }
            )

        return {
            "attempt_id": str(attempt.id),
            "examination_id": str(exam.id),
            "title": exam.title,
            "subject": to_ref(exam.subject),
            "status": attempt.status,
            "started_at": utc.to_representation(attempt.started_at),
            "deadline_at": utc.to_representation(attempt.deadline_at),
            "server_time": utc.to_representation(timezone.now()),
            "submitted_at": utc.to_representation(attempt.submitted_at),
            "questions": questions_payload,
        }


class AnswerItemInputSerializer(serializers.Serializer):
    question_id = serializers.UUIDField()
    selected_option_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, default=list
    )
    text_answer = serializers.CharField(required=False, allow_null=True, allow_blank=True, default=None)
    is_marked_for_review = serializers.BooleanField(required=False, default=False)


class AnswerSaveInputSerializer(serializers.Serializer):
    answers = AnswerItemInputSerializer(many=True)
    client_request_id = serializers.CharField(required=False, allow_blank=True, default="")


class AttemptSubmitInputSerializer(serializers.Serializer):
    confirm = serializers.BooleanField()
    client_request_id = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_confirm(self, value):
        if not value:
            raise serializers.ValidationError("Submission must be confirmed.")
        return value


class StudentPracticeQuizSerializer(serializers.Serializer):
    def to_representation(self, quiz: PracticeQuiz):
        utc = UTCDateTimeField()
        q_count = quiz.quiz_questions.count()
        return {
            "id": str(quiz.id),
            "title": quiz.title,
            "subject": to_ref(quiz.subject),
            "topic": quiz.topic,
            "difficulty": quiz.difficulty,
            "question_count": q_count,
            "estimated_minutes": max(2, q_count * 2),
            "status": quiz.status,
            "instant_feedback": quiz.instant_feedback,
            "show_explanations": quiz.show_explanations,
            "question_ids": [
                str(qid)
                for qid in quiz.quiz_questions.order_by("order").values_list("question_id", flat=True)
            ],
            "attempt_count": quiz.attempt_count,
            "average_score": float(quiz.average_score) if quiz.average_score is not None else None,
            "owner": {"id": str(quiz.creator_id), "full_name": quiz.creator.user.full_name},
            "updated_at": utc.to_representation(quiz.updated_at),
        }


class PracticeAttemptSerializer(serializers.Serializer):
    """Initial practice attempt payload — excludes is_correct and explanations."""

    def to_representation(self, pa: PracticeAttempt):
        utc = UTCDateTimeField()
        quiz_data = StudentPracticeQuizSerializer(pa.quiz).data
        q_items = []
        for qq in pa.quiz.quiz_questions.select_related("question").prefetch_related("question__options").order_by("order"):
            q = qq.question
            q_items.append(
                {
                    "id": str(q.id),
                    "order": qq.order,
                    "question_type": q.question_type,
                    "question_text": q.question_text,
                    "marks": float(q.default_marks),
                    "options": [
                        {"id": str(o.id), "text": o.option_text}
                        for o in q.options.order_by("option_order")
                    ],
                }
            )
        return {
            "id": str(pa.id),
            "quiz": quiz_data,
            "started_at": utc.to_representation(pa.started_at),
            "questions": q_items,
        }
