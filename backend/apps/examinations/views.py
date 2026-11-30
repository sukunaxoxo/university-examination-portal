"""
Examination views for Faculty and Admin portals.
"""
from decimal import Decimal
import statistics

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import exceptions, generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from academics.models import FacultyAssignment
from accounts.models import StudentProfile
from attempts.models import ExamAttempt
from audit.models import AuditLog
from common.audit import audit_action
from common.exceptions import ExamLockedError, InvalidTransitionError, ResultsNotReadyError
from common.models import InstitutionSettings
from common.pagination import StandardResultsPagination
from common.permissions import IsAdmin, IsExamOwner, IsFaculty
from common.utils import (
    grade_for_percentage,
    validate_enum_param,
    validate_ordering_param,
    validate_uuid_param,
)
from examinations.models import Examination
from examinations.serializers import (
    FacultyExaminationDetailSerializer,
    FacultyExaminationSerializer,
)
from examinations.services import ExamLifecycleService
from results.models import Result


def _faculty_visible_exams(user_id):
    assigned_pairs = list(
        FacultyAssignment.objects.filter(faculty_id=user_id, is_active=True).values_list(
            "subject_id", "academic_class_id"
        )
    )
    q_filter = Q(creator_id=user_id)
    for subj_id, cls_id in assigned_pairs:
        q_filter |= Q(subject_id=subj_id, assignments__academic_class_id=cls_id)
    return (
        Examination.objects.filter(q_filter)
        .distinct()
        .select_related("creator__user", "subject__department")
        .prefetch_related("assignments__academic_class", "exam_questions", "history")
    )


def _get_faculty_exam_or_404(user_id, exam_id):
    exam = _faculty_visible_exams(user_id).filter(pk=exam_id).first()
    if exam is None:
        raise exceptions.NotFound("This examination does not exist or is not assigned to you.")
    return exam


class FacultyExaminationListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsFaculty]
    serializer_class = FacultyExaminationSerializer

    def get_queryset(self):
        ExamLifecycleService.sync_expired_examinations()
        qs = _faculty_visible_exams(self.request.user.id)

        status_param = validate_enum_param(
            self.request.query_params.get("status"),
            set(Examination.Status.values),
            "status",
        )
        if status_param:
            qs = qs.filter(status=status_param)

        subj = validate_uuid_param(self.request.query_params.get("subject"), "subject")
        if subj:
            qs = qs.filter(subject_id=subj)

        cls = validate_uuid_param(self.request.query_params.get("class"), "class")
        if cls:
            qs = qs.filter(assignments__academic_class_id=cls)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(subject__name__icontains=search))

        ordering = validate_ordering_param(
            self.request.query_params.get("ordering"),
            {"start_at", "-start_at", "title", "-title", "updated_at", "-updated_at"},
            "-start_at",
        )
        return qs.order_by(ordering)

    def perform_create(self, serializer):
        exam = serializer.save(creator=self.request.user.faculty_profile)
        audit_action(
            self.request,
            "exam.create",
            "Examination",
            target_id=exam.id,
            target_label=exam.title,
        )


class FacultyExaminationDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsFaculty]

    def get_serializer_class(self):
        if self.request.method == "GET":
            return FacultyExaminationDetailSerializer
        return FacultyExaminationSerializer

    def get_object(self):
        ExamLifecycleService.sync_expired_examinations()
        return _get_faculty_exam_or_404(self.request.user.id, self.kwargs["pk"])

    def partial_update(self, request, *args, **kwargs):
        if "status" in request.data:
            raise InvalidTransitionError("Examination status cannot be modified via PATCH.")
        return super().partial_update(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        if "status" in request.data:
            raise InvalidTransitionError("Examination status cannot be modified via PUT/PATCH.")
        exam = self.get_object()
        if exam.creator_id != request.user.id:
            raise exceptions.PermissionDenied("Only the owner can edit this examination.")
        if exam.status not in (Examination.Status.DRAFT, Examination.Status.SCHEDULED):
            raise ExamLockedError(
                "This examination is locked because students have started or it has finished."
            )
        response = super().update(request, *args, **kwargs)
        audit_action(
            request,
            "exam.update",
            "Examination",
            target_id=exam.id,
            target_label=exam.title,
        )
        return response


class FacultyExamScheduleView(APIView):
    permission_classes = [IsFaculty]

    def post(self, request, pk):
        exam = _get_faculty_exam_or_404(request.user.id, pk)
        if exam.creator_id != request.user.id:
            raise exceptions.PermissionDenied("Only the examination owner can schedule it.")

        def check_schedule(e):
            if not e.exam_questions.exists():
                raise exceptions.ValidationError({"questions": ["Add at least one question before scheduling."]})
            if not e.assignments.exists():
                raise exceptions.ValidationError({"class_ids": ["Assign at least one class before scheduling."]})
            if e.start_at <= timezone.now():
                raise exceptions.ValidationError({"start_at": ["The start time must be in the future."]})
            if e.end_at <= e.start_at:
                raise exceptions.ValidationError({"end_at": ["The end time must be after start time."]})
            if not FacultyAssignment.objects.filter(
                faculty_id=request.user.id, subject=e.subject, is_active=True
            ).exists():
                raise exceptions.PermissionDenied("Subject is not in your active assignments.")

        ExamLifecycleService.transition_status(
            exam,
            Examination.Status.SCHEDULED,
            actor_name=request.user.full_name,
            note="Scheduled for target classes.",
            extra_check=check_schedule,
            request=request,
            actor_user=request.user,
        )
        ExamLifecycleService.lock_exam_questions(exam)
        if InstitutionSettings.get_solo().notify_on_schedule_change:
            ExamLifecycleService.notify_assigned_students(
                exam,
                "EXAM_SCHEDULED",
                "Examination scheduled",
                f"{exam.title} has been scheduled.",
                f"/student/examinations/{exam.id}",
            )
        return Response(FacultyExaminationSerializer(exam).data)


class FacultyExamPublishView(APIView):
    permission_classes = [IsFaculty]

    def post(self, request, pk):
        exam = _get_faculty_exam_or_404(request.user.id, pk)
        if exam.creator_id != request.user.id:
            raise exceptions.PermissionDenied("Only the examination owner can publish it.")

        ExamLifecycleService.transition_status(
            exam,
            Examination.Status.LIVE,
            actor_name=request.user.full_name,
            note="Opened availability window.",
            request=request,
            actor_user=request.user,
        )
        ExamLifecycleService.lock_exam_questions(exam)
        return Response(FacultyExaminationSerializer(exam).data)


class FacultyExamCancelView(APIView):
    permission_classes = [IsFaculty]

    def post(self, request, pk):
        exam = _get_faculty_exam_or_404(request.user.id, pk)
        if exam.creator_id != request.user.id:
            raise exceptions.PermissionDenied("Only the examination owner can cancel it.")

        ExamLifecycleService.transition_status(
            exam,
            Examination.Status.CANCELLED,
            actor_name=request.user.full_name,
            note="Cancelled by owner.",
            request=request,
            actor_user=request.user,
        )
        if InstitutionSettings.get_solo().notify_on_schedule_change:
            ExamLifecycleService.notify_assigned_students(
                exam,
                "EXAM_CHANGED",
                "Examination cancelled",
                f"{exam.title} has been cancelled.",
                f"/student/examinations/{exam.id}",
            )
        return Response(FacultyExaminationSerializer(exam).data)


class FacultyExamEvaluateView(APIView):
    permission_classes = [IsFaculty]

    def post(self, request, pk):
        ExamLifecycleService.sync_expired_examinations()
        exam = _get_faculty_exam_or_404(request.user.id, pk)
        if exam.creator_id != request.user.id:
            raise exceptions.PermissionDenied("Only the examination owner can finalise evaluation.")

        def finalize(e):
            from attempts.services import EvaluationService

            for attempt in e.attempts.exclude(status="IN_PROGRESS"):
                if not hasattr(attempt, "result"):
                    EvaluationService.evaluate_attempt(attempt)
                if attempt.status != ExamAttempt.Status.EVALUATED:
                    attempt.status = ExamAttempt.Status.EVALUATED
                    attempt.save(update_fields=["status", "updated_at"])

        ExamLifecycleService.transition_status(
            exam,
            Examination.Status.EVALUATED,
            actor_name=request.user.full_name,
            note="Evaluation finalised.",
            extra_check=finalize,
            request=request,
            actor_user=request.user,
        )
        return Response(FacultyExaminationSerializer(exam).data)


class FacultyExamPublishResultsView(APIView):
    permission_classes = [IsFaculty]

    def post(self, request, pk):
        exam = _get_faculty_exam_or_404(request.user.id, pk)
        if exam.creator_id != request.user.id:
            raise exceptions.PermissionDenied("Only the examination owner can publish results.")

        def publish_all(e):
            now = timezone.now()
            Result.objects.filter(attempt__examination=e).update(
                publication_status=Result.PublicationStatus.PUBLISHED,
                published_at=now,
            )

        ExamLifecycleService.transition_status(
            exam,
            Examination.Status.PUBLISHED,
            actor_name=request.user.full_name,
            note="Results released to students.",
            extra_check=publish_all,
            request=request,
            actor_user=request.user,
        )
        if InstitutionSettings.get_solo().notify_on_result_publish:
            ExamLifecycleService.notify_assigned_students(
                exam,
                "RESULT_PUBLISHED",
                "Result published",
                f"{exam.title} result is available.",
                "/student/results",
            )
        audit_action(
            request,
            "result.publish",
            "Examination",
            target_id=exam.id,
            target_label=exam.title,
        )
        return Response(FacultyExaminationSerializer(exam).data)


class FacultyExamSubmissionsView(APIView):
    permission_classes = [IsFaculty]

    def get(self, request, pk):
        ExamLifecycleService.sync_expired_examinations()
        exam = _get_faculty_exam_or_404(request.user.id, pk)

        status_filter = validate_enum_param(
            request.query_params.get("status"),
            set(ExamAttempt.Status.values) | {"NOT_STARTED"},
            "status",
        )
        search = (request.query_params.get("search") or "").strip().lower()

        class_ids = list(exam.assignments.values_list("academic_class_id", flat=True))
        students = (
            StudentProfile.objects.filter(academic_class_id__in=class_ids, user__status="ACTIVE")
            .select_related("user", "academic_class")
            .order_by("roll_number")
        )
        attempts_by_student = {}
        for att in exam.attempts.select_related("result").order_by("attempt_number"):
            attempts_by_student[att.student_id] = att

        has_short = any(
            eq.question_snapshot.get("question_type") == "SHORT_ANSWER"
            for eq in exam.exam_questions.all()
        )

        all_rows = []
        for sp in students:
            att = attempts_by_student.get(sp.user_id)
            row_status = att.status if att else "NOT_STARTED"
            needs_manual = bool(
                att and exam.status == Examination.Status.COMPLETED and has_short
            )
            score_val = None
            if att and exam.status in (Examination.Status.EVALUATED, Examination.Status.PUBLISHED):
                if hasattr(att, "result"):
                    score_val = float(att.result.score)
                elif att.score is not None:
                    score_val = float(att.score)

            all_rows.append(
                {
                    "id": str(att.id) if att else f"none-{sp.user_id}",
                    "student": {
                        "id": str(sp.user_id),
                        "full_name": sp.user.full_name,
                        "roll_number": sp.roll_number,
                    },
                    "class_name": sp.academic_class.name if sp.academic_class else "—",
                    "started_at": att.started_at.isoformat().replace("+00:00", "Z") if att else None,
                    "submitted_at": (
                        att.submitted_at.isoformat().replace("+00:00", "Z")
                        if att and att.submitted_at
                        else None
                    ),
                    "status": row_status,
                    "score": score_val,
                    "needs_manual": needs_manual,
                }
            )

        summary = {
            "assigned": len(all_rows),
            "started": sum(1 for r in all_rows if r["status"] != "NOT_STARTED"),
            "submitted": sum(1 for r in all_rows if r["submitted_at"] is not None),
            "not_started": sum(1 for r in all_rows if r["status"] == "NOT_STARTED"),
            "pending_manual": sum(1 for r in all_rows if r["needs_manual"]),
        }

        filtered = all_rows
        if status_filter:
            filtered = [r for r in filtered if r["status"] == status_filter]
        if search:
            filtered = [
                r
                for r in filtered
                if search in r["student"]["full_name"].lower()
                or search in r["student"]["roll_number"].lower()
            ]

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(filtered, request, view=self)
        response = paginator.get_paginated_response(page)
        response.data["summary"] = summary
        return response


class FacultyExamResultsView(APIView):
    permission_classes = [IsFaculty]

    def get(self, request, pk):
        ExamLifecycleService.sync_expired_examinations()
        exam = _get_faculty_exam_or_404(request.user.id, pk)
        if exam.status not in (
            Examination.Status.COMPLETED,
            Examination.Status.EVALUATED,
            Examination.Status.PUBLISHED,
        ):
            raise ResultsNotReadyError("Results are available once the examination has completed.")

        results = (
            Result.objects.filter(attempt__examination=exam)
            .select_related("attempt__student__user", "attempt__student__academic_class")
            .order_by("-score")
        )

        student_rows = []
        scores = []
        topics_agg = {}

        for res in results:
            sp = res.attempt.student
            sc = float(res.score)
            pct = float(res.percentage)
            scores.append(sc)
            passed = Decimal(str(res.percentage)) >= exam.pass_percentage
            student_rows.append(
                {
                    "id": str(res.attempt_id),
                    "full_name": sp.user.full_name,
                    "roll_number": sp.roll_number,
                    "class_name": sp.academic_class.name if sp.academic_class else "—",
                    "score": sc,
                    "percentage": pct,
                    "grade": res.grade or grade_for_percentage(pct),
                    "status": "PASS" if passed else "FAIL",
                }
            )
            for t in res.topic_breakdown or []:
                topic_name = t["topic"]
                bucket = topics_agg.setdefault(topic_name, {"got": 0.0, "max": 0.0})
                bucket["got"] += float(t.get("got", 0))
                bucket["max"] += float(t.get("max", 0))

        sorted_scores = sorted(scores)
        avg = round(sum(sorted_scores) / len(sorted_scores), 1) if sorted_scores else 0
        med = round(statistics.median(sorted_scores), 1) if sorted_scores else 0
        pass_pct = (
            round(sum(1 for r in student_rows if r["status"] == "PASS") / len(student_rows) * 100, 1)
            if student_rows
            else 0
        )

        labels = ["0–20%", "20–40%", "40–60%", "60–80%", "80–100%"]
        distribution = []
        for idx, label in enumerate(labels):
            cnt = sum(
                1 for r in student_rows if min(4, max(0, int(r["percentage"] // 20))) == idx
            )
            distribution.append({"range": label, "count": cnt})

        topics = [
            {
                "topic": topic,
                "percentage": round((vals["got"] / vals["max"]) * 100) if vals["max"] else 0,
            }
            for topic, vals in topics_agg.items()
        ]

        return Response(
            {
                "examination_id": str(exam.id),
                "publication_status": "PUBLISHED" if exam.status == Examination.Status.PUBLISHED else "PENDING",
                "average": avg,
                "median": med,
                "highest": sorted_scores[-1] if sorted_scores else 0,
                "lowest": sorted_scores[0] if sorted_scores else 0,
                "pass_percentage": pass_pct,
                "maximum_marks": float(exam.total_marks),
                "distribution": distribution,
                "topics": topics,
                "students": student_rows,
            }
        )


class AdminExaminationListView(generics.ListAPIView):
    permission_classes = [IsAdmin]
    serializer_class = FacultyExaminationSerializer

    def get_queryset(self):
        ExamLifecycleService.sync_expired_examinations()
        qs = (
            Examination.objects.all()
            .select_related("creator__user", "subject__department")
            .prefetch_related("assignments__academic_class", "exam_questions", "history")
        )
        status_param = validate_enum_param(
            self.request.query_params.get("status"), set(Examination.Status.values), "status"
        )
        if status_param:
            qs = qs.filter(status=status_param)
        dept = validate_uuid_param(self.request.query_params.get("department"), "department")
        if dept:
            qs = qs.filter(subject__department_id=dept)
        subj = validate_uuid_param(self.request.query_params.get("subject"), "subject")
        if subj:
            qs = qs.filter(subject_id=subj)
        fac = validate_uuid_param(self.request.query_params.get("faculty"), "faculty")
        if fac:
            qs = qs.filter(creator_id=fac)
        cls = validate_uuid_param(self.request.query_params.get("class"), "class")
        if cls:
            qs = qs.filter(assignments__academic_class_id=cls)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(subject__name__icontains=search)
                | Q(creator__user__first_name__icontains=search)
                | Q(creator__user__last_name__icontains=search)
            )
        ordering = validate_ordering_param(
            self.request.query_params.get("ordering"),
            {"start_at", "-start_at", "title", "-title"},
            "-start_at",
        )
        return qs.order_by(ordering).distinct()


class AdminExaminationDetailView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request, pk):
        ExamLifecycleService.sync_expired_examinations()
        exam = generics.get_object_or_404(
            Examination.objects.select_related("creator__user", "subject__department").prefetch_related(
                "assignments__academic_class", "exam_questions", "history"
            ),
            pk=pk,
        )
        data = FacultyExaminationSerializer(exam).data
        from audit.serializers import AuditLogSerializer

        logs = AuditLog.objects.filter(
            Q(target_id=str(exam.id)) | Q(target_label=exam.title)
        ).select_related("actor")[:8]
        data["audit"] = AuditLogSerializer(logs, many=True).data
        return Response(data)


class AdminExaminationCancelView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        exam = generics.get_object_or_404(Examination, pk=pk)
        reason = (request.data.get("reason") or "").strip()
        if len(reason) < 10:
            raise exceptions.ValidationError(
                {"reason": ["Give a reason of at least 10 characters."]}
            )

        ExamLifecycleService.transition_status(
            exam,
            Examination.Status.CANCELLED,
            actor_name=request.user.full_name,
            note=f"Administrative cancellation: {reason}",
            request=request,
            actor_user=request.user,
        )
        if InstitutionSettings.get_solo().notify_on_schedule_change:
            ExamLifecycleService.notify_assigned_students(
                exam,
                "EXAM_CHANGED",
                "Examination cancelled",
                f"{exam.title} has been cancelled: {reason}",
                f"/student/examinations/{exam.id}",
            )
        return Response(FacultyExaminationSerializer(exam).data)
