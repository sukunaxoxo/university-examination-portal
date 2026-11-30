"""
Dashboards, Faculty Analytics, and Admin Institution Settings views.
"""
from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from academics.models import Department
from accounts.models import StudentProfile
from accounts.serializers import FacultyProfileSerializer, StudentProfileSerializer
from accounts.views_users import ManagedUserSerializer
from announcements.models import Announcement
from announcements.serializers import AnnouncementSerializer
from attempts.models import ExamAttempt
from attempts.serializers import StudentExamSerializer, compute_student_exam_state
from attempts.views import _latest_attempts_map, _student_class_exams_qs
from audit.models import AuditLog
from audit.serializers import AuditLogSerializer
from common.audit import audit_action
from common.models import InstitutionSettings
from common.permissions import IsAdmin, IsFaculty, IsStudent
from common.serializers import UTCModelSerializer
from common.utils import validate_date_param, validate_uuid_param
from examinations.models import ExamStatusHistory, Examination
from examinations.serializers import FacultyExaminationSerializer
from examinations.services import ExamLifecycleService
from examinations.views import _faculty_visible_exams
from results.models import Result
from results.serializers import StudentResultSerializer

User = get_user_model()


class InstitutionSettingsSerializer(UTCModelSerializer):
    class Meta:
        model = InstitutionSettings
        fields = [
            "institution_name",
            "display_name",
            "academic_year",
            "timezone",
            "default_duration_minutes",
            "default_attempt_limit",
            "default_shuffle_questions",
            "default_negative_marking",
            "default_result_release",
            "default_answer_review",
            "password_min_length",
            "password_requires_symbol",
            "session_access_minutes",
            "session_refresh_days",
            "notify_on_result_publish",
            "notify_on_schedule_change",
            "maintenance_banner_enabled",
            "maintenance_message",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]


class AdminSettingsView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        cfg = InstitutionSettings.get_solo()
        return Response(InstitutionSettingsSerializer(cfg).data)

    def patch(self, request):
        cfg = InstitutionSettings.get_solo()
        serializer = InstitutionSettingsSerializer(cfg, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        changed_fields = sorted(serializer.validated_data.keys())
        serializer.save(updated_by=request.user)
        audit_action(
            request,
            "settings.update",
            "Settings",
            target_id="1",
            target_label="Institution settings",
            metadata={"fields": ", ".join(changed_fields)},
        )
        return Response(InstitutionSettingsSerializer(cfg).data)


class StudentDashboardView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        ExamLifecycleService.sync_expired_examinations()
        profile = request.user.student_profile
        exams = list(_student_class_exams_qs(profile).order_by("start_at"))
        attempts_map = _latest_attempts_map(profile, [e.id for e in exams])

        serialized_exams = StudentExamSerializer(
            exams, many=True, context={"attempts_map": attempts_map}
        ).data

        upcoming = [
            e for e in serialized_exams if e["student_state"] in ("UPCOMING", "AVAILABLE", "IN_PROGRESS")
        ]
        upcoming.sort(key=lambda x: x["start_at"])

        all_results = list(
            Result.objects.filter(attempt__student=profile)
            .select_related("attempt__examination__subject")
            .order_by("-attempt__examination__start_at")
        )
        serialized_results = StudentResultSerializer(all_results, many=True).data
        published_results = [r for r in all_results if r.publication_status == Result.PublicationStatus.PUBLISHED]

        score_trend = [
            {
                "label": r.attempt.examination.start_at.strftime("%d %b"),
                "value": round(float(r.percentage), 1),
            }
            for r in reversed(published_results)
        ]

        subj_map = {}
        for r in published_results:
            subj_map.setdefault(r.attempt.examination.subject.name, []).append(float(r.percentage))
        subject_performance = [
            {"label": name, "value": round(sum(vals) / len(vals))}
            for name, vals in subj_map.items()
        ]

        now = timezone.now()
        ann_qs = (
            Announcement.objects.filter(
                status=Announcement.Status.PUBLISHED,
                visible_from__lte=now,
            )
            .filter(Q(visible_until__isnull=True) | Q(visible_until__gt=now))
            .select_related("author")
            .order_by("-published_at")
        )
        visible_anns = []
        for a in ann_qs:
            if a.audience in (Announcement.Audience.ALL, Announcement.Audience.STUDENTS):
                visible_anns.append(a)
            elif (
                a.audience == Announcement.Audience.CLASSES
                and profile.academic_class_id
                and str(profile.academic_class_id) in [str(c) for c in (a.audience_class_ids or [])]
            ):
                visible_anns.append(a)
            if len(visible_anns) >= 3:
                break

        return Response(
            {
                "profile": StudentProfileSerializer(profile).data,
                "metrics": {
                    "upcoming": sum(1 for e in serialized_exams if e["student_state"] == "UPCOMING"),
                    "available": sum(
                        1 for e in serialized_exams if e["student_state"] in ("AVAILABLE", "IN_PROGRESS")
                    ),
                    "completed": len(all_results),
                    "published_results": len(published_results),
                },
                "next_exam": upcoming[0] if upcoming else None,
                "upcoming": upcoming,
                "recent_results": serialized_results[:5],
                "score_trend": score_trend,
                "subject_performance": subject_performance,
                "announcements": AnnouncementSerializer(visible_anns, many=True).data,
            }
        )


class FacultyDashboardView(APIView):
    permission_classes = [IsFaculty]

    def get(self, request):
        ExamLifecycleService.sync_expired_examinations()
        profile = request.user.faculty_profile
        exams = list(_faculty_visible_exams(request.user.id))

        schedule = sorted(
            [e for e in exams if e.status in (Examination.Status.SCHEDULED, Examination.Status.LIVE)],
            key=lambda x: x.start_at,
        )
        recent = sorted(exams, key=lambda x: x.updated_at, reverse=True)[:5]

        total_submissions = sum(
            e.attempts.exclude(status=ExamAttempt.Status.IN_PROGRESS).count() for e in exams
        )
        pending_eval_attempts = sum(
            e.attempts.filter(
                status__in=[ExamAttempt.Status.SUBMITTED, ExamAttempt.Status.AUTO_SUBMITTED]
            ).count()
            for e in exams
        )
        pending_publish_exams = sum(1 for e in exams if e.status == Examination.Status.EVALUATED)

        submission_trend = []
        for e in sorted(exams, key=lambda x: x.start_at):
            sub_cnt = e.attempts.exclude(status=ExamAttempt.Status.IN_PROGRESS).count()
            if sub_cnt > 0:
                submission_trend.append(
                    {
                        "label": f"{e.subject.code} {e.start_at.strftime('%d %b')}",
                        "value": sub_cnt,
                    }
                )

        class_performance = []
        for e in exams:
            if e.status in (Examination.Status.EVALUATED, Examination.Status.PUBLISHED):
                res_list = list(Result.objects.filter(attempt__examination=e))
                if res_list:
                    avg = round(sum(float(r.percentage) for r in res_list) / len(res_list), 1)
                else:
                    avg = 0
                short_type = "Quiz" if e.exam_type == Examination.ExamType.QUIZ else "Exam"
                class_performance.append(
                    {"label": f"{e.subject.code} · {short_type}", "value": avg}
                )

        return Response(
            {
                "profile": FacultyProfileSerializer(profile).data,
                "metrics": {
                    "active": sum(1 for e in exams if e.status == Examination.Status.LIVE),
                    "upcoming": sum(1 for e in exams if e.status == Examination.Status.SCHEDULED),
                    "submissions": total_submissions,
                    "pending_review": pending_eval_attempts + pending_publish_exams,
                },
                "schedule": FacultyExaminationSerializer(schedule, many=True).data,
                "recent": FacultyExaminationSerializer(recent, many=True).data,
                "submission_trend": submission_trend,
                "class_performance": class_performance,
            }
        )


class FacultyAnalyticsView(APIView):
    permission_classes = [IsFaculty]

    def get(self, request):
        ExamLifecycleService.sync_expired_examinations()
        subj_filter = validate_uuid_param(request.query_params.get("subject"), "subject")
        cls_filter = validate_uuid_param(request.query_params.get("class"), "class")
        date_from = validate_date_param(request.query_params.get("date_from"), "date_from")
        date_to = validate_date_param(request.query_params.get("date_to"), "date_to")

        qs = _faculty_visible_exams(request.user.id).filter(
            status__in=[Examination.Status.EVALUATED, Examination.Status.PUBLISHED]
        )
        if subj_filter:
            qs = qs.filter(subject_id=subj_filter)
        if cls_filter:
            qs = qs.filter(assignments__academic_class_id=cls_filter)
        if date_from:
            qs = qs.filter(start_at__gte=date_from)
        if date_to:
            qs = qs.filter(start_at__lte=date_to)

        exams = sorted(list(qs.distinct()), key=lambda x: x.start_at)
        score_trend = []
        participation = []
        class_map = {}
        topic_map = {}
        exam_avgs = []
        part_rates = []

        for e in exams:
            res_qs = Result.objects.filter(attempt__examination=e).select_related(
                "attempt__student__academic_class"
            )
            if cls_filter:
                res_qs = res_qs.filter(attempt__student__academic_class_id=cls_filter)
            results = list(res_qs)

            avg = round(sum(float(r.percentage) for r in results) / len(results), 1) if results else 0
            exam_avgs.append(avg)
            label = f"{e.subject.code} {e.start_at.strftime('%d %b')}"
            score_trend.append({"label": label, "value": avg})

            class_ids = [a.academic_class_id for a in e.assignments.all()]
            assigned_cnt = StudentProfile.objects.filter(
                academic_class_id__in=class_ids, user__status="ACTIVE"
            ).count()
            sub_cnt = e.attempts.exclude(status=ExamAttempt.Status.IN_PROGRESS).count()
            prate = round((sub_cnt / max(1, assigned_cnt)) * 100, 1)
            part_rates.append(prate)
            participation.append({"label": label, "value": prate})

            for r in results:
                cname = (
                    r.attempt.student.academic_class.name
                    if r.attempt.student.academic_class
                    else "—"
                )
                class_map.setdefault(cname, []).append(float(r.percentage))
                for t in r.topic_breakdown or []:
                    topic_map.setdefault(t["topic"], []).append(float(t["percentage"]))

        class_comparison = [
            {"label": name, "value": round(sum(vals) / len(vals))}
            for name, vals in class_map.items()
        ]
        topic_performance = sorted(
            [
                {"label": topic, "value": round(sum(vals) / len(vals))}
                for topic, vals in topic_map.items()
            ],
            key=lambda x: x["value"],
        )

        return Response(
            {
                "score_trend": score_trend,
                "class_comparison": class_comparison,
                "topic_performance": topic_performance,
                "participation": participation,
                "overall_average": round(sum(exam_avgs) / len(exam_avgs)) if exam_avgs else 0,
                "participation_rate": round(sum(part_rates) / len(part_rates)) if part_rates else 0,
            }
        )


class AdminDashboardView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        ExamLifecycleService.sync_expired_examinations()

        students_count = User.objects.filter(role=User.Role.STUDENT).count()
        active_faculty_count = User.objects.filter(
            role=User.Role.FACULTY, status=User.Status.ACTIVE
        ).count()
        active_exams_count = Examination.objects.filter(
            status__in=[Examination.Status.LIVE, Examination.Status.SCHEDULED]
        ).count()
        total_exams_count = Examination.objects.count()
        pending_users_count = User.objects.filter(status=User.Status.PENDING).count()
        evaluated_exams_count = Examination.objects.filter(
            status=Examination.Status.EVALUATED
        ).count()

        recent_history = (
            ExamStatusHistory.objects.select_related("examination__subject")
            .order_by("-at")[:7]
        )
        activity = [
            {
                "at": h.at.isoformat().replace("+00:00", "Z"),
                "title": f"{h.examination.subject.code} · {h.status.lower()}",
                "detail": f"{h.examination.title} — {h.note}",
            }
            for h in recent_history
        ]

        recent_exams = (
            Examination.objects.select_related("subject")
            .prefetch_related("assignments")
            .order_by("start_at")
        )
        participation = []
        for e in recent_exams:
            sub_cnt = e.attempts.exclude(status=ExamAttempt.Status.IN_PROGRESS).count()
            if sub_cnt > 0:
                class_ids = [a.academic_class_id for a in e.assignments.all()]
                assigned = StudentProfile.objects.filter(
                    academic_class_id__in=class_ids, user__status="ACTIVE"
                ).count()
                participation.append(
                    {
                        "label": f"{e.subject.code} {e.start_at.strftime('%d %b')}",
                        "value": round((sub_cnt / max(1, assigned)) * 100),
                    }
                )
        participation = participation[-8:]

        dept_dist = [
            {"label": d.code, "value": d.student_cnt}
            for d in Department.objects.annotate(student_cnt=Count("students")).order_by("code")
        ]

        recent_users = (
            User.objects.select_related(
                "student_profile__department",
                "student_profile__academic_class",
                "faculty_profile__department",
            )
            .order_by("-created_at")[:5]
        )
        recent_audit = AuditLog.objects.select_related("actor").order_by("-created_at")[:6]

        cfg = InstitutionSettings.get_solo()
        notices = []
        if pending_users_count:
            notices.append(f"{pending_users_count} accounts awaiting approval.")
        if evaluated_exams_count:
            notices.append("Evaluated results are awaiting publication by faculty.")
        if cfg.maintenance_banner_enabled:
            notices.append("Maintenance banner is visible to all users.")

        return Response(
            {
                "metrics": {
                    "students": students_count,
                    "active_faculty": active_faculty_count,
                    "active_exams": active_exams_count,
                    "total_exams": total_exams_count,
                    "pending_actions": pending_users_count + evaluated_exams_count,
                },
                "activity": activity,
                "participation": participation,
                "department_distribution": dept_dist,
                "recent_users": ManagedUserSerializer(recent_users, many=True).data,
                "recent_audit": AuditLogSerializer(recent_audit, many=True).data,
                "notices": notices,
            }
        )
