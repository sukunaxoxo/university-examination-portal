"""
Student views for examinations, attempt engine, and practice quizzes.
"""
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import exceptions, generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from academics.models import ClassSubject
from attempts.models import AttemptAnswer, ExamAttempt, PracticeAttempt
from attempts.serializers import (
    AnswerSaveInputSerializer,
    AttemptSubmitInputSerializer,
    PracticeAttemptSerializer,
    StudentAttemptSerializer,
    StudentExamSerializer,
    StudentPracticeQuizSerializer,
    compute_student_exam_state,
)
from attempts.services import EvaluationService, auto_submit_expired_attempts
from common.audit import audit_action
from common.exceptions import (
    AttemptClosedError,
    AttemptLimitReachedError,
    ExamNotAvailableError,
)
from common.pagination import StandardResultsPagination
from common.permissions import IsStudent
from common.serializers import UTCDateTimeField
from common.utils import (
    validate_date_param,
    validate_enum_param,
    validate_ordering_param,
    validate_uuid_param,
)
from examinations.models import Examination
from examinations.services import ExamLifecycleService
from question_bank.models import PracticeQuiz


def _student_class_exams_qs(student_profile):
    if not student_profile or not student_profile.academic_class_id:
        return Examination.objects.none()
    return (
        Examination.objects.filter(assignments__academic_class_id=student_profile.academic_class_id)
        .exclude(status=Examination.Status.DRAFT)
        .distinct()
        .select_related("subject__department", "creator__user")
        .prefetch_related("assignments__academic_class", "exam_questions")
    )


def _latest_attempts_map(student_profile, exam_ids):
    attempts_map = {}
    if not student_profile or not exam_ids:
        return attempts_map
    for att in ExamAttempt.objects.filter(
        student=student_profile, examination_id__in=exam_ids
    ).order_by("attempt_number"):
        attempts_map[att.examination_id] = att
    return attempts_map


class StudentExaminationListView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        ExamLifecycleService.sync_expired_examinations()
        profile = request.user.student_profile
        qs = _student_class_exams_qs(profile)

        subj = validate_uuid_param(request.query_params.get("subject"), "subject")
        if subj:
            qs = qs.filter(subject_id=subj)

        exam_type = validate_enum_param(
            request.query_params.get("exam_type"),
            set(Examination.ExamType.values),
            "exam_type",
        )
        if exam_type:
            qs = qs.filter(exam_type=exam_type)

        date_from = validate_date_param(request.query_params.get("date_from"), "date_from")
        if date_from:
            qs = qs.filter(start_at__gte=date_from)

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(subject__name__icontains=search))

        state_filter = validate_enum_param(
            request.query_params.get("state"),
            {
                "UPCOMING",
                "AVAILABLE",
                "LIVE",
                "IN_PROGRESS",
                "COMPLETED",
                "EVALUATED",
                "PUBLISHED",
                "CANCELLED",
            },
            "state",
        )

        ordering = validate_ordering_param(
            request.query_params.get("ordering"),
            {"start_at", "-start_at", "title", "-title"},
            "-start_at",
        )
        exams = list(qs.order_by(ordering))
        attempts_map = _latest_attempts_map(profile, [e.id for e in exams])

        if state_filter:
            filtered = []
            for e in exams:
                st = compute_student_exam_state(e, attempts_map.get(e.id))
                if state_filter == "COMPLETED":
                    if st in ("COMPLETED", "EVALUATED", "PUBLISHED"):
                        filtered.append(e)
                elif state_filter == "LIVE":
                    if st in ("AVAILABLE", "IN_PROGRESS", "LIVE"):
                        filtered.append(e)
                elif st == state_filter:
                    filtered.append(e)
            exams = filtered

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(exams, request, view=self)
        serializer = StudentExamSerializer(
            page, many=True, context={"attempts_map": attempts_map}
        )
        return paginator.get_paginated_response(serializer.data)


class StudentExaminationDetailView(APIView):
    permission_classes = [IsStudent]

    def get(self, request, pk):
        ExamLifecycleService.sync_expired_examinations()
        profile = request.user.student_profile
        exam = _student_class_exams_qs(profile).filter(pk=pk).first()
        if exam is None:
            raise exceptions.NotFound("This examination is not assigned to you or does not exist.")
        attempts_map = _latest_attempts_map(profile, [exam.id])
        return Response(StudentExamSerializer(exam, context={"attempts_map": attempts_map}).data)


class StudentExaminationStartView(APIView):
    permission_classes = [IsStudent]

    def post(self, request, pk):
        ExamLifecycleService.sync_expired_examinations()
        profile = request.user.student_profile
        exam = _student_class_exams_qs(profile).filter(pk=pk).first()
        if exam is None:
            raise exceptions.NotFound("This examination is not assigned to you or does not exist.")

        with transaction.atomic():
            exam_locked = Examination.objects.select_for_update().get(pk=exam.pk)
            existing_in_progress = (
                ExamAttempt.objects.select_for_update()
                .filter(
                    examination=exam_locked,
                    student=profile,
                    status=ExamAttempt.Status.IN_PROGRESS,
                )
                .first()
            )
            if existing_in_progress is not None:
                return Response(StudentAttemptSerializer(existing_in_progress).data)

            attempt_count = ExamAttempt.objects.filter(
                examination=exam_locked, student=profile
            ).count()
            if attempt_count >= exam_locked.attempt_limit:
                raise AttemptLimitReachedError("You have already submitted this examination.")

            now = timezone.now()
            if exam_locked.status != Examination.Status.LIVE:
                raise ExamNotAvailableError("This examination is not currently available.")
            if now < exam_locked.start_at or now >= exam_locked.end_at:
                raise ExamNotAvailableError("This examination is outside its availability window.")

            deadline = min(
                now + timedelta(minutes=exam_locked.duration_minutes),
                exam_locked.end_at,
            )
            attempt = ExamAttempt.objects.create(
                examination=exam_locked,
                student=profile,
                attempt_number=attempt_count + 1,
                deadline_at=deadline,
                status=ExamAttempt.Status.IN_PROGRESS,
            )

        audit_action(
            request,
            "attempt.start",
            "Attempt",
            target_id=attempt.id,
            target_label=exam.title,
        )
        return Response(StudentAttemptSerializer(attempt).data, status=status.HTTP_200_OK)


class StudentAttemptDetailView(APIView):
    permission_classes = [IsStudent]

    def get(self, request, pk):
        ExamLifecycleService.sync_expired_examinations()
        attempt = (
            ExamAttempt.objects.select_related("examination__subject", "student")
            .filter(pk=pk, student=request.user.student_profile)
            .first()
        )
        if attempt is None:
            raise exceptions.NotFound("This attempt does not exist.")
        return Response(StudentAttemptSerializer(attempt).data)


class StudentAttemptSaveAnswersView(APIView):
    permission_classes = [IsStudent]

    def patch(self, request, pk):
        auto_submit_expired_attempts()
        profile = request.user.student_profile

        serializer = AnswerSaveInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        answers_data = serializer.validated_data["answers"]

        with transaction.atomic():
            attempt = (
                ExamAttempt.objects.select_for_update()
                .select_related("examination")
                .filter(pk=pk, student=profile)
                .first()
            )
            if attempt is None:
                raise exceptions.NotFound("This attempt does not exist.")

            now = timezone.now()
            if attempt.status != ExamAttempt.Status.IN_PROGRESS or now >= attempt.deadline_at:
                if attempt.status == ExamAttempt.Status.IN_PROGRESS and now >= attempt.deadline_at:
                    attempt.status = ExamAttempt.Status.AUTO_SUBMITTED
                    attempt.submitted_at = attempt.deadline_at
                    attempt.submission_source = "AUTO"
                    attempt.save(update_fields=["status", "submitted_at", "submission_source", "updated_at"])
                    EvaluationService.evaluate_attempt(attempt)
                raise AttemptClosedError("This attempt is closed. Answers can no longer be changed.")

            eq_map = {
                eq.id: eq
                for eq in attempt.examination.exam_questions.all()
            }

            for item in answers_data:
                qid = item["question_id"]
                eq = eq_map.get(qid)
                if eq is None:
                    raise exceptions.ValidationError(
                        {"answers": [f"Question {qid} does not belong to this examination."]}
                    )

                snap = eq.question_snapshot or {}
                qtype = snap.get("question_type", "SINGLE_CHOICE")
                valid_opt_ids = {str(o["id"]) for o in snap.get("options", [])}
                selected_ids = [str(oid) for oid in item.get("selected_option_ids", [])]
                text_answer = item.get("text_answer")

                if qtype == "SHORT_ANSWER":
                    if selected_ids:
                        raise exceptions.ValidationError(
                            {"answers": ["Short-answer questions cannot have selected_option_ids."]}
                        )
                    if text_answer is not None and not isinstance(text_answer, str):
                        raise exceptions.ValidationError(
                            {"answers": ["text_answer must be a string."]}
                        )
                else:
                    if any(oid not in valid_opt_ids for oid in selected_ids):
                        raise exceptions.ValidationError(
                            {"answers": ["Selected option does not belong to this question."]}
                        )
                    if qtype in ("SINGLE_CHOICE", "TRUE_FALSE") and len(selected_ids) > 1:
                        raise exceptions.ValidationError(
                            {"answers": [f"{qtype} allows at most one selected option."]}
                        )

                AttemptAnswer.objects.update_or_create(
                    attempt=attempt,
                    exam_question=eq,
                    defaults={
                        "selected_option_ids": selected_ids,
                        "text_answer": text_answer,
                        "is_marked_for_review": bool(item.get("is_marked_for_review", False)),
                    },
                )

        utc = UTCDateTimeField()
        return Response(
            {
                "saved": True,
                "saved_at": utc.to_representation(timezone.now()),
                "attempt_status": attempt.status,
            }
        )


class StudentAttemptSubmitView(APIView):
    permission_classes = [IsStudent]

    def post(self, request, pk):
        auto_submit_expired_attempts()
        profile = request.user.student_profile

        serializer = AttemptSubmitInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        client_request_id = serializer.validated_data.get("client_request_id") or ""

        with transaction.atomic():
            attempt = (
                ExamAttempt.objects.select_for_update()
                .select_related("examination")
                .filter(pk=pk, student=profile)
                .first()
            )
            if attempt is None:
                raise exceptions.NotFound("This attempt does not exist.")

            if attempt.status == ExamAttempt.Status.IN_PROGRESS:
                now = timezone.now()
                attempt.status = (
                    ExamAttempt.Status.AUTO_SUBMITTED
                    if now >= attempt.deadline_at
                    else ExamAttempt.Status.SUBMITTED
                )
                attempt.submitted_at = min(now, attempt.deadline_at) if attempt.status == ExamAttempt.Status.AUTO_SUBMITTED else now
                attempt.submission_source = "AUTO" if attempt.status == ExamAttempt.Status.AUTO_SUBMITTED else "STUDENT"
                attempt.submit_request_id = client_request_id
                attempt.save(
                    update_fields=[
                        "status",
                        "submitted_at",
                        "submission_source",
                        "submit_request_id",
                        "updated_at",
                    ]
                )
                result = EvaluationService.evaluate_attempt(attempt)
                audit_action(
                    request,
                    "attempt.submit",
                    "Attempt",
                    target_id=attempt.id,
                    target_label=attempt.examination.title,
                )
            else:
                result = EvaluationService.evaluate_attempt(attempt)

        utc = UTCDateTimeField()
        return Response(
            {
                "attempt_id": str(attempt.id),
                "status": attempt.status,
                "submitted_at": utc.to_representation(attempt.submitted_at),
                "result_status": result.publication_status,
            }
        )


def _student_practice_qs(profile):
    if not profile or not profile.academic_class_id:
        return PracticeQuiz.objects.none()
    subject_ids = ClassSubject.objects.filter(
        academic_class_id=profile.academic_class_id
    ).values_list("subject_id", flat=True)
    return (
        PracticeQuiz.objects.filter(status=PracticeQuiz.Status.ACTIVE, subject_id__in=subject_ids)
        .select_related("subject", "creator__user")
        .prefetch_related("quiz_questions")
    )


def _practice_question_feedback(question, item, show_explanations: bool):
    correct_ids = [str(o.id) for o in question.options.filter(is_correct=True)]
    selected_ids = [str(x) for x in (item.get("selected_option_ids") or [])]
    text_ans = (item.get("text_answer") or "").strip()

    if question.question_type == "SHORT_ANSWER":
        ok = bool(text_ans) and text_ans.lower() == (question.correct_text or "").strip().lower()
    else:
        ok = len(selected_ids) > 0 and set(selected_ids) == set(correct_ids)

    return {
        "question_id": str(question.id),
        "is_correct": ok,
        "correct_option_ids": correct_ids,
        "correct_text": question.correct_text,
        "explanation": question.explanation if show_explanations else None,
    }


class StudentPracticeListView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        profile = request.user.student_profile
        qs = _student_practice_qs(profile)

        subj = validate_uuid_param(request.query_params.get("subject"), "subject")
        if subj:
            qs = qs.filter(subject_id=subj)

        diff = validate_enum_param(
            request.query_params.get("difficulty"), {"EASY", "MEDIUM", "HARD"}, "difficulty"
        )
        if diff:
            qs = qs.filter(difficulty=diff)

        qc = validate_enum_param(
            request.query_params.get("question_count"), {"SHORT", "LONG"}, "question_count"
        )

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(topic__icontains=search)
                | Q(subject__name__icontains=search)
            )

        quizzes = list(qs.order_by("-updated_at"))
        if qc == "SHORT":
            quizzes = [q for q in quizzes if q.quiz_questions.count() <= 4]
        elif qc == "LONG":
            quizzes = [q for q in quizzes if q.quiz_questions.count() > 4]

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(quizzes, request, view=self)
        resp = paginator.get_paginated_response(StudentPracticeQuizSerializer(page, many=True).data)

        utc = UTCDateTimeField()
        recent_attempts = (
            PracticeAttempt.objects.filter(
                student=profile, status=PracticeAttempt.Status.COMPLETED
            )
            .select_related("quiz")
            .order_by("-completed_at")[:5]
        )
        resp.data["recent"] = [
            {
                "quiz_title": pa.quiz.title,
                "at": utc.to_representation(pa.completed_at or pa.started_at),
                "score": pa.score,
                "total": pa.total_questions,
            }
            for pa in recent_attempts
        ]
        return resp


class StudentPracticeDetailView(APIView):
    permission_classes = [IsStudent]

    def get(self, request, pk):
        quiz = _student_practice_qs(request.user.student_profile).filter(pk=pk).first()
        if quiz is None:
            raise exceptions.NotFound("This practice quiz is not available.")
        return Response(StudentPracticeQuizSerializer(quiz).data)


class StudentPracticeStartView(APIView):
    permission_classes = [IsStudent]

    def post(self, request, pk):
        profile = request.user.student_profile
        quiz = _student_practice_qs(profile).filter(pk=pk).first()
        if quiz is None:
            raise exceptions.NotFound("This practice quiz is not available.")
        pa = PracticeAttempt.objects.create(
            quiz=quiz,
            student=profile,
            total_questions=quiz.quiz_questions.count(),
            status=PracticeAttempt.Status.IN_PROGRESS,
        )
        return Response(PracticeAttemptSerializer(pa).data)


class StudentPracticeAttemptDetailView(APIView):
    permission_classes = [IsStudent]

    def get(self, request, pk):
        pa = (
            PracticeAttempt.objects.select_related("quiz__subject", "quiz__creator__user")
            .filter(pk=pk, student=request.user.student_profile)
            .first()
        )
        if pa is None:
            raise exceptions.NotFound("This practice attempt does not exist.")
        return Response(PracticeAttemptSerializer(pa).data)


class StudentPracticeAttemptSaveView(APIView):
    permission_classes = [IsStudent]

    def patch(self, request, pk):
        pa = (
            PracticeAttempt.objects.select_related("quiz")
            .filter(pk=pk, student=request.user.student_profile)
            .first()
        )
        if pa is None:
            raise exceptions.NotFound("This practice attempt does not exist.")

        answers = request.data.get("answers")
        if not isinstance(answers, list) or not answers:
            raise exceptions.ValidationError({"answers": ["Provide at least one answer item."]})

        q_map = {
            str(qq.question_id): qq.question
            for qq in pa.quiz.quiz_questions.select_related("question").prefetch_related(
                "question__options"
            )
        }

        saved_answers = dict(pa.answers_json or {})
        last_feedback = None
        for item in answers:
            qid = str(item.get("question_id", ""))
            q = q_map.get(qid)
            if q is None:
                raise exceptions.ValidationError({"answers": ["Question does not belong to this quiz."]})
            saved_answers[qid] = {
                "selected_option_ids": [str(x) for x in (item.get("selected_option_ids") or [])],
                "text_answer": item.get("text_answer"),
            }
            if pa.quiz.instant_feedback:
                last_feedback = _practice_question_feedback(q, item, pa.quiz.show_explanations)

        pa.answers_json = saved_answers
        pa.save(update_fields=["answers_json"])
        return Response({"saved": True, "feedback": last_feedback})


class StudentPracticeAttemptSubmitView(APIView):
    permission_classes = [IsStudent]

    def post(self, request, pk):
        pa = (
            PracticeAttempt.objects.select_related("quiz")
            .filter(pk=pk, student=request.user.student_profile)
            .first()
        )
        if pa is None:
            raise exceptions.NotFound("This practice attempt does not exist.")

        submitted_answers = request.data.get("answers")
        ans_by_qid = dict(pa.answers_json or {})
        if isinstance(submitted_answers, list):
            for item in submitted_answers:
                qid = str(item.get("question_id", ""))
                ans_by_qid[qid] = {
                    "selected_option_ids": [str(x) for x in (item.get("selected_option_ids") or [])],
                    "text_answer": item.get("text_answer"),
                }

        quiz = pa.quiz
        quiz_questions = list(
            quiz.quiz_questions.select_related("question")
            .prefetch_related("question__options")
            .order_by("order")
        )

        feedback_list = []
        correct = 0
        unanswered = 0
        for qq in quiz_questions:
            q = qq.question
            ans = ans_by_qid.get(str(q.id), {"selected_option_ids": [], "text_answer": None})
            sel = ans.get("selected_option_ids") or []
            txt = ans.get("text_answer")
            if (q.question_type == "SHORT_ANSWER" and not (txt and str(txt).strip())) or (
                q.question_type != "SHORT_ANSWER" and len(sel) == 0
            ):
                unanswered += 1
            fb = _practice_question_feedback(q, ans, quiz.show_explanations)
            if fb["is_correct"]:
                correct += 1
            feedback_list.append(fb)

        total = len(quiz_questions)
        incorrect = total - correct - unanswered

        if pa.status != PracticeAttempt.Status.COMPLETED:
            with transaction.atomic():
                pa.answers_json = ans_by_qid
                pa.score = correct
                pa.total_questions = total
                pa.status = PracticeAttempt.Status.COMPLETED
                pa.completed_at = timezone.now()
                pa.save()

                quiz.attempt_count = PracticeAttempt.objects.filter(
                    quiz=quiz, status=PracticeAttempt.Status.COMPLETED
                ).count()
                completed_scores = list(
                    PracticeAttempt.objects.filter(
                        quiz=quiz, status=PracticeAttempt.Status.COMPLETED, score__isnull=False
                    ).values_list("score", "total_questions")
                )
                if completed_scores:
                    avg_pct = sum(
                        (Decimal(sc) / Decimal(tot) * Decimal("100")) if tot else Decimal("0")
                        for sc, tot in completed_scores
                    ) / Decimal(len(completed_scores))
                    quiz.average_score = avg_pct.quantize(Decimal("0.01"))
                quiz.save(update_fields=["attempt_count", "average_score", "updated_at"])

        return Response(
            {
                "score": correct,
                "total": total,
                "correct": correct,
                "incorrect": incorrect,
                "unanswered": unanswered,
                "feedback": feedback_list,
            }
        )
