"""
Views for student results, history, analytics, and admin results summary.
"""
from datetime import timedelta

from django.db.models import Q
from django.utils import timezone
from rest_framework import exceptions
from rest_framework.response import Response
from rest_framework.views import APIView

from attempts.models import ExamAttempt, PracticeAttempt
from common.pagination import StandardResultsPagination
from common.permissions import IsAdmin, IsStudent
from common.serializers import UTCDateTimeField, to_ref
from common.utils import validate_enum_param, validate_int_param, validate_ordering_param, validate_uuid_param
from examinations.models import Examination
from results.models import Result
from results.serializers import StudentResultSerializer


class StudentResultListView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        profile = request.user.student_profile
        all_results = list(
            Result.objects.filter(attempt__student=profile)
            .select_related("attempt__examination__subject")
            .order_by("-attempt__examination__start_at")
        )

        published = [r for r in all_results if r.publication_status == Result.PublicationStatus.PUBLISHED]
        avg = (
            round(sum(float(r.percentage) for r in published) / len(published), 2)
            if published
            else None
        )
        best = max((float(r.percentage) for r in published), default=None)
        trend = (
            round(float(published[0].percentage) - float(published[1].percentage), 2)
            if len(published) >= 2
            else None
        )

        subj = validate_uuid_param(request.query_params.get("subject"), "subject")
        status_param = validate_enum_param(
            request.query_params.get("status"), set(Result.PublicationStatus.values), "status"
        )
        search = (request.query_params.get("search") or "").strip().lower()

        filtered = all_results
        if subj:
            filtered = [r for r in filtered if str(r.attempt.examination.subject_id) == subj]
        if status_param:
            filtered = [r for r in filtered if r.publication_status == status_param]
        if search:
            filtered = [r for r in filtered if search in r.attempt.examination.title.lower()]

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(filtered, request, view=self)
        resp = paginator.get_paginated_response(StudentResultSerializer(page, many=True).data)
        resp.data["summary"] = {
            "published": len(published),
            "average": avg,
            "best": best,
            "trend": trend,
        }
        return resp


class StudentResultDetailView(APIView):
    permission_classes = [IsStudent]

    def get(self, request, pk):
        profile = request.user.student_profile
        res = (
            Result.objects.select_related("attempt__examination__subject")
            .filter(Q(pk=pk) | Q(attempt_id=pk), attempt__student=profile)
            .first()
        )
        if res is None:
            raise exceptions.NotFound("This result does not exist.")
        return Response(StudentResultSerializer(res, context={"detail": True}).data)


class StudentHistoryView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        profile = request.user.student_profile
        activity_filter = validate_enum_param(
            request.query_params.get("activity"), {"EXAMINATION", "PRACTICE"}, "activity"
        )
        subj_filter = validate_uuid_param(request.query_params.get("subject"), "subject")
        search = (request.query_params.get("search") or "").strip().lower()
        ordering = validate_ordering_param(
            request.query_params.get("ordering"), {"at", "-at"}, "-at"
        )

        utc = UTCDateTimeField()
        items = []

        if activity_filter in (None, "EXAMINATION"):
            attempts = (
                ExamAttempt.objects.filter(student=profile)
                .select_related("examination__subject", "result")
            )
            for att in attempts:
                res = getattr(att, "result", None)
                is_pub = bool(res and res.publication_status == Result.PublicationStatus.PUBLISHED)
                item_status = (
                    "IN_PROGRESS"
                    if att.status == ExamAttempt.Status.IN_PROGRESS
                    else ("PUBLISHED" if is_pub else "AWAITING_PUBLICATION")
                )
                score_str = f"{float(res.score):g}/{float(res.maximum_marks):g}" if is_pub else None
                link = (
                    f"/student/examinations/{att.examination_id}"
                    if att.status == ExamAttempt.Status.IN_PROGRESS
                    else (f"/student/results/{res.id}" if res else None)
                )
                items.append(
                    {
                        "id": str(att.id),
                        "at": utc.to_representation(att.submitted_at or att.started_at),
                        "activity": "EXAMINATION",
                        "title": att.examination.title,
                        "subject": to_ref(att.examination.subject),
                        "status": item_status,
                        "score": score_str,
                        "link": link,
                    }
                )

        if activity_filter in (None, "PRACTICE"):
            p_attempts = PracticeAttempt.objects.filter(
                student=profile, status=PracticeAttempt.Status.COMPLETED
            ).select_related("quiz__subject")
            for pa in p_attempts:
                items.append(
                    {
                        "id": str(pa.id),
                        "at": utc.to_representation(pa.completed_at or pa.started_at),
                        "activity": "PRACTICE",
                        "title": pa.quiz.title,
                        "subject": to_ref(pa.quiz.subject),
                        "status": "COMPLETED",
                        "score": f"{pa.score or 0}/{pa.total_questions}",
                        "link": f"/student/practice/{pa.quiz_id}",
                    }
                )

        if subj_filter:
            items = [i for i in items if i["subject"]["id"] == subj_filter]
        if search:
            items = [i for i in items if search in i["title"].lower()]

        items.sort(key=lambda x: x["at"] or "", reverse=(ordering == "-at"))
        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(items, request, view=self)
        return paginator.get_paginated_response(page)


class StudentAnalyticsView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        profile = request.user.student_profile
        range_days = validate_int_param(request.query_params.get("range"), "range", 1, 3650)
        subj_filter = validate_uuid_param(request.query_params.get("subject"), "subject")

        qs = Result.objects.filter(
            attempt__student=profile,
            publication_status=Result.PublicationStatus.PUBLISHED,
        ).select_related("attempt__examination__subject")

        if range_days is not None:
            since = timezone.now() - timedelta(days=range_days)
            qs = qs.filter(attempt__examination__start_at__gte=since)
        if subj_filter:
            qs = qs.filter(attempt__examination__subject_id=subj_filter)

        results = list(qs.order_by("attempt__examination__start_at"))
        score_trend = [
            {
                "label": r.attempt.examination.start_at.strftime("%d %b"),
                "value": round(float(r.percentage), 1),
            }
            for r in results
        ]

        subj_map = {}
        topic_map = {}
        total_correct = 0
        total_attempted = 0
        for r in results:
            sname = r.attempt.examination.subject.name
            subj_map.setdefault(sname, []).append(float(r.percentage))
            total_correct += r.correct_count
            total_attempted += r.correct_count + r.incorrect_count
            for t in r.topic_breakdown or []:
                topic_map.setdefault(t["topic"], []).append(float(t["percentage"]))

        subject_comparison = [
            {"label": name, "value": round(sum(vals) / len(vals))}
            for name, vals in subj_map.items()
        ]
        topic_performance = sorted(
            [
                {"label": topic, "value": round(sum(vals) / len(vals))}
                for topic, vals in topic_map.items()
            ],
            key=lambda x: x["value"],
            reverse=True,
        )

        practice_count = PracticeAttempt.objects.filter(
            student=profile, status=PracticeAttempt.Status.COMPLETED
        ).count()
        accuracy = round((total_correct / total_attempted) * 100) if total_attempted else 0
        avg = (
            round(sum(float(r.percentage) for r in results) / len(results))
            if results
            else 0
        )

        strengths = [
            f"{t['label']} — average {t['value']}% across published results"
            for t in topic_performance
            if t["value"] >= 75
        ][:3]
        improvements = [
            f"{t['label']} — average {t['value']}% across published results"
            for t in topic_performance
            if t["value"] < 60
        ][-3:]

        return Response(
            {
                "score_trend": score_trend,
                "subject_comparison": subject_comparison,
                "topic_performance": topic_performance,
                "accuracy": accuracy,
                "attempts": len(results),
                "practice_attempts": practice_count,
                "average": avg,
                "strengths": strengths,
                "improvements": improvements,
            }
        )


class AdminResultsSummaryView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        dept_filter = validate_uuid_param(request.query_params.get("department"), "department")
        subj_filter = validate_uuid_param(request.query_params.get("subject"), "subject")
        cls_filter = validate_uuid_param(request.query_params.get("class"), "class")
        status_filter = validate_enum_param(
            request.query_params.get("status"), {"PUBLISHED", "PENDING"}, "status"
        )

        qs = (
            Examination.objects.filter(
                status__in=[
                    Examination.Status.COMPLETED,
                    Examination.Status.EVALUATED,
                    Examination.Status.PUBLISHED,
                ]
            )
            .select_related("subject__department")
            .prefetch_related("assignments__academic_class", "attempts__result")
        )
        if dept_filter:
            qs = qs.filter(subject__department_id=dept_filter)
        if subj_filter:
            qs = qs.filter(subject_id=subj_filter)
        if cls_filter:
            qs = qs.filter(assignments__academic_class_id=cls_filter)

        rows = []
        for exam in qs.distinct():
            pub_status = "PUBLISHED" if exam.status == Examination.Status.PUBLISHED else "PENDING"
            if status_filter and pub_status != status_filter:
                continue
            exam_results = [
                att.result for att in exam.attempts.all() if hasattr(att, "result")
            ]
            pcts = [float(r.percentage) for r in exam_results]
            avg = round(sum(pcts) / len(pcts)) if pcts else 0
            pass_rate = (
                round(
                    sum(1 for p in pcts if p >= float(exam.pass_percentage)) / len(pcts) * 100
                )
                if pcts
                else 0
            )
            rows.append(
                {
                    "examination_id": str(exam.id),
                    "title": exam.title,
                    "subject": to_ref(exam.subject),
                    "department": to_ref(exam.subject.department),
                    "class_names": [a.academic_class.name for a in exam.assignments.all()],
                    "publication_status": pub_status,
                    "average": avg,
                    "pass_rate": pass_rate,
                    "candidates": exam.attempts.count(),
                }
            )

        dep_map = {}
        for r in rows:
            key = r["department"].get("code") or r["department"]["name"]
            dep_map.setdefault(key, []).append(r["average"])
        department_averages = [
            {"label": k, "value": round(sum(v) / len(v))} for k, v in dep_map.items()
        ]
        status_counts = [
            {
                "label": "Published",
                "value": sum(1 for r in rows if r["publication_status"] == "PUBLISHED"),
            },
            {
                "label": "Awaiting publication",
                "value": sum(1 for r in rows if r["publication_status"] == "PENDING"),
            },
        ]
        return Response(
            {
                "rows": rows,
                "department_averages": department_averages,
                "status_counts": status_counts,
            }
        )
