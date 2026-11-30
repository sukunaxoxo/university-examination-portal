"""
Faculty views for Question Bank and Practice Quizzes.
"""
from django.db.models import Count, Exists, OuterRef, Q
from rest_framework import exceptions, generics, status
from rest_framework.response import Response

from academics.models import FacultyAssignment
from common.audit import audit_action
from common.exceptions import QuestionInUseError
from common.permissions import IsFaculty
from common.utils import validate_enum_param, validate_ordering_param, validate_uuid_param
from examinations.models import ExamQuestion
from question_bank.models import PracticeQuiz, Question
from question_bank.serializers import FacultyPracticeQuizSerializer, FacultyQuestionSerializer


def _faculty_subject_ids(user_id):
    return FacultyAssignment.objects.filter(faculty_id=user_id, is_active=True).values_list(
        "subject_id", flat=True
    )


class FacultyQuestionListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsFaculty]
    serializer_class = FacultyQuestionSerializer

    def get_queryset(self):
        subject_ids = _faculty_subject_ids(self.request.user.id)
        locked_subq = ExamQuestion.objects.filter(original_question=OuterRef("pk")).exclude(
            examination__status="DRAFT"
        )
        qs = (
            Question.objects.filter(Q(subject_id__in=subject_ids) | Q(owner_id=self.request.user.id))
            .select_related("owner__user", "subject")
            .prefetch_related("options")
            .annotate(
                annotated_usage_count=Count("exam_questions__examination_id", distinct=True),
                annotated_used_in_locked_exam=Exists(locked_subq),
            )
        )

        subject_param = validate_uuid_param(self.request.query_params.get("subject"), "subject")
        if subject_param:
            qs = qs.filter(subject_id=subject_param)

        diff = validate_enum_param(
            self.request.query_params.get("difficulty"), {"EASY", "MEDIUM", "HARD"}, "difficulty"
        )
        if diff:
            qs = qs.filter(difficulty=diff)

        qtype = validate_enum_param(
            self.request.query_params.get("question_type"),
            {"SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER"},
            "question_type",
        )
        if qtype:
            qs = qs.filter(question_type=qtype)

        status_param = validate_enum_param(
            self.request.query_params.get("status"), {"ACTIVE", "INACTIVE"}, "status"
        )
        if status_param == "ACTIVE":
            qs = qs.filter(is_active=True)
        elif status_param == "INACTIVE":
            qs = qs.filter(is_active=False)

        is_active_param = self.request.query_params.get("is_active")
        if is_active_param not in (None, "", "ALL"):
            lowered = is_active_param.lower()
            if lowered == "true":
                qs = qs.filter(is_active=True)
            elif lowered == "false":
                qs = qs.filter(is_active=False)
            else:
                raise exceptions.ValidationError({"is_active": ["Must be 'true' or 'false'."]})

        owner_param = validate_enum_param(self.request.query_params.get("owner"), {"MINE"}, "owner")
        if owner_param == "MINE":
            qs = qs.filter(owner_id=self.request.user.id)

        topic = (self.request.query_params.get("topic") or "").strip()
        if topic:
            qs = qs.filter(topic__icontains=topic)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(question_text__icontains=search) | Q(topic__icontains=search))

        ordering = validate_ordering_param(
            self.request.query_params.get("ordering"),
            {"updated_at", "-updated_at", "topic", "-topic", "created_at", "-created_at"},
            "-updated_at",
        )
        return qs.order_by(ordering)

    def perform_create(self, serializer):
        subject = serializer.validated_data["subject"]
        assigned = FacultyAssignment.objects.filter(
            faculty_id=self.request.user.id,
            subject=subject,
            is_active=True,
        ).exists()
        if not assigned:
            raise exceptions.PermissionDenied("You can only add questions to your assigned subjects.")

        question = serializer.save(owner=self.request.user.faculty_profile)
        audit_action(
            self.request,
            "question.create",
            "Question",
            target_id=question.id,
            target_label=question.question_text[:60],
        )


class FacultyQuestionDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsFaculty]
    serializer_class = FacultyQuestionSerializer

    def get_queryset(self):
        subject_ids = _faculty_subject_ids(self.request.user.id)
        return (
            Question.objects.filter(
                Q(subject_id__in=subject_ids) | Q(owner_id=self.request.user.id)
            )
            .select_related("owner__user", "subject")
            .prefetch_related("options")
        )

    def get_object(self):
        # First check existence in faculty's scope; if owned by another faculty in unassigned subject -> 404,
        # if in assigned subject (or exists for edit/delete) and not owner -> 403 on write!
        obj = generics.get_object_or_404(
            Question.objects.select_related("owner__user", "subject").prefetch_related("options"),
            pk=self.kwargs["pk"],
        )
        subject_ids = set(_faculty_subject_ids(self.request.user.id))
        if obj.owner_id != self.request.user.id and obj.subject_id not in subject_ids:
            if self.request.method in ("PATCH", "PUT", "DELETE"):
                raise exceptions.PermissionDenied("You can only edit or delete questions you own.")
            raise exceptions.NotFound("This question does not exist.")
        return obj

    def perform_update(self, serializer):
        question = serializer.instance
        if question.owner_id != self.request.user.id:
            raise exceptions.PermissionDenied("You can only edit questions you own.")
        new_subject = serializer.validated_data.get("subject", question.subject)
        if not FacultyAssignment.objects.filter(
            faculty_id=self.request.user.id, subject=new_subject, is_active=True
        ).exists():
            raise exceptions.PermissionDenied("You can only assign questions to your assigned subjects.")
        updated = serializer.save()
        audit_action(
            self.request,
            "question.update",
            "Question",
            target_id=updated.id,
            target_label=updated.question_text[:60],
        )

    def destroy(self, request, *args, **kwargs):
        question = self.get_object()
        if question.owner_id != request.user.id:
            raise exceptions.PermissionDenied("You can only delete questions you own.")
        if question.exam_questions.exists():
            raise QuestionInUseError(
                "This question is used in an examination. Deactivate it instead."
            )
        qid = question.id
        label = question.question_text[:60]
        question.delete()
        audit_action(request, "question.delete", "Question", target_id=qid, target_label=label)
        return Response(status=status.HTTP_204_NO_CONTENT)


class FacultyQuizListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsFaculty]
    serializer_class = FacultyPracticeQuizSerializer

    def get_queryset(self):
        subject_ids = _faculty_subject_ids(self.request.user.id)
        qs = (
            PracticeQuiz.objects.filter(
                Q(subject_id__in=subject_ids) | Q(creator_id=self.request.user.id)
            )
            .select_related("creator__user", "subject")
            .prefetch_related("quiz_questions")
        )
        subj = validate_uuid_param(self.request.query_params.get("subject"), "subject")
        if subj:
            qs = qs.filter(subject_id=subj)
        status_param = validate_enum_param(
            self.request.query_params.get("status"), {"DRAFT", "ACTIVE", "ARCHIVED"}, "status"
        )
        if status_param:
            qs = qs.filter(status=status_param)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(topic__icontains=search))
        return qs.order_by("-updated_at")

    def perform_create(self, serializer):
        quiz = serializer.save(creator=self.request.user.faculty_profile)
        audit_action(
            self.request,
            "quiz.create",
            "PracticeQuiz",
            target_id=quiz.id,
            target_label=quiz.title,
        )


class FacultyQuizDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsFaculty]
    serializer_class = FacultyPracticeQuizSerializer

    def get_queryset(self):
        subject_ids = _faculty_subject_ids(self.request.user.id)
        return (
            PracticeQuiz.objects.filter(
                Q(subject_id__in=subject_ids) | Q(creator_id=self.request.user.id)
            )
            .select_related("creator__user", "subject")
            .prefetch_related("quiz_questions")
        )

    def perform_update(self, serializer):
        if serializer.instance.creator_id != self.request.user.id:
            # Allow faculty assigned to subject to update status or require owner?
            # Wait: check ownership on quiz edits for safety
            if not FacultyAssignment.objects.filter(
                faculty_id=self.request.user.id,
                subject=serializer.instance.subject,
                is_active=True,
            ).exists():
                raise exceptions.PermissionDenied("You do not have permission to edit this quiz.")
        quiz = serializer.save()
        audit_action(
            self.request,
            f"quiz.{quiz.status.lower()}" if "status" in self.request.data else "quiz.update",
            "PracticeQuiz",
            target_id=quiz.id,
            target_label=quiz.title,
        )
