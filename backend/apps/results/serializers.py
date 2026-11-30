"""
Serializers for student results.
"""
from rest_framework import serializers

from common.serializers import UTCDateTimeField, to_ref
from examinations.models import Examination
from results.models import Result


class StudentResultSerializer(serializers.Serializer):
    """
    Student-facing Result serializer.
    When publication_status != PUBLISHED, strictly omits score, percentage, grade,
    correct_count, incorrect_count, and unanswered_count from the response body.
    """

    def to_representation(self, result: Result):
        utc = UTCDateTimeField()
        exam = result.attempt.examination
        detail = bool(self.context.get("detail", False))
        is_published = result.publication_status == Result.PublicationStatus.PUBLISHED

        payload = {
            "id": str(result.id),
            "examination": {"id": str(exam.id), "title": exam.title},
            "subject": to_ref(exam.subject),
            "exam_date": utc.to_representation(exam.start_at),
            "maximum_marks": float(result.maximum_marks),
            "publication_status": result.publication_status,
            "published_at": utc.to_representation(result.published_at) if is_published else None,
            "academic_period": f"Semester {exam.semester} · {exam.academic_year}",
            "remarks": result.faculty_remarks if is_published else None,
            "topic_performance": (
                [{"topic": t["topic"], "percentage": t["percentage"]} for t in (result.topic_breakdown or [])]
                if is_published and detail
                else None
            ),
            "review": (
                result.review_data
                if is_published and detail and exam.answer_review == Examination.AnswerReview.AFTER_PUBLICATION
                else None
            ),
        }

        if is_published:
            payload["score"] = float(result.score)
            payload["percentage"] = float(result.percentage)
            payload["grade"] = result.grade
            payload["correct_count"] = result.correct_count
            payload["incorrect_count"] = result.incorrect_count
            payload["unanswered_count"] = result.unanswered_count

        return payload
