"""
Announcement and Public Institution views.
"""
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import exceptions, generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import StudentProfile
from announcements.models import Announcement
from announcements.serializers import AnnouncementSerializer, FacultyAnnouncementSerializer
from common.audit import audit_action
from common.models import InstitutionSettings
from common.permissions import IsAdmin, IsFaculty
from common.utils import validate_enum_param
from notifications.models import Notification

User = get_user_model()


def _active_window_filter():
    now = timezone.now()
    return Q(visible_from__lte=now) & (Q(visible_until__isnull=True) | Q(visible_until__gt=now))


def _notify_announcement_audience(ann: Announcement):
    if ann.status != Announcement.Status.PUBLISHED:
        return
    recipients = User.objects.none()
    if ann.audience == Announcement.Audience.ALL:
        recipients = User.objects.filter(status="ACTIVE", role__in=["STUDENT", "FACULTY"])
    elif ann.audience == Announcement.Audience.STUDENTS:
        recipients = User.objects.filter(status="ACTIVE", role="STUDENT")
    elif ann.audience == Announcement.Audience.FACULTY:
        recipients = User.objects.filter(status="ACTIVE", role="FACULTY")
    elif ann.audience == Announcement.Audience.CLASSES:
        class_ids = ann.audience_class_ids or []
        user_ids = StudentProfile.objects.filter(
            academic_class_id__in=class_ids, user__status="ACTIVE"
        ).values_list("user_id", flat=True)
        recipients = User.objects.filter(id__in=user_ids)

    Notification.objects.bulk_create(
        [
            Notification(
                recipient=u,
                notification_type=Notification.Type.ANNOUNCEMENT,
                title=ann.title,
                message=ann.summary,
                target_url=f"/announcements/{ann.id}",
            )
            for u in recipients
        ]
    )


@method_decorator(ensure_csrf_cookie, name="dispatch")
class PublicInstitutionView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        cfg = InstitutionSettings.get_solo()
        words = cfg.institution_name.split()
        short_name = "".join(w[0].upper() for w in words[:3]) or "UEP"
        return Response(
            {
                "name": cfg.institution_name,
                "shortName": short_name,
                "unit": "Office of the Controller of Examinations",
                "academicYear": cfg.academic_year,
                "address": "University Road, Sector 12, Pune 411007, Maharashtra",
                "email": "examinations@university.example.edu",
                "phone": "+91 20 0000 0000",
                "helpdeskHours": "Mon–Sat, 09:30–17:30 IST",
                "maintenance_banner_enabled": cfg.maintenance_banner_enabled,
                "maintenance_message": cfg.maintenance_message,
            }
        )


class PublicAnnouncementListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    serializer_class = AnnouncementSerializer

    def get_queryset(self):
        qs = (
            Announcement.objects.filter(
                status=Announcement.Status.PUBLISHED,
                audience=Announcement.Audience.ALL,
            )
            .filter(_active_window_filter())
            .select_related("author")
        )
        cat = validate_enum_param(
            self.request.query_params.get("category"), set(Announcement.Category.values), "category"
        )
        if cat:
            qs = qs.filter(category=cat)
        prio = validate_enum_param(
            self.request.query_params.get("priority"), set(Announcement.Priority.values), "priority"
        )
        if prio:
            qs = qs.filter(priority=prio)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(summary__icontains=search))
        return qs.order_by("-published_at", "-updated_at")


class PublicAnnouncementDetailView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, pk):
        ann = (
            Announcement.objects.filter(
                pk=pk,
                status=Announcement.Status.PUBLISHED,
                audience=Announcement.Audience.ALL,
            )
            .filter(_active_window_filter())
            .select_related("author")
            .first()
        )
        if ann is None:
            raise exceptions.NotFound("This announcement does not exist or is no longer available.")

        related = (
            Announcement.objects.filter(
                status=Announcement.Status.PUBLISHED,
                audience=Announcement.Audience.ALL,
                category=ann.category,
            )
            .filter(_active_window_filter())
            .exclude(pk=ann.pk)
            .select_related("author")
            .order_by("-published_at")[:3]
        )
        data = AnnouncementSerializer(ann).data
        data["related"] = AnnouncementSerializer(related, many=True).data
        return Response(data)


class AdminAnnouncementListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdmin]
    serializer_class = AnnouncementSerializer

    def get_queryset(self):
        qs = Announcement.objects.select_related("author").all()
        status_param = validate_enum_param(
            self.request.query_params.get("status"), set(Announcement.Status.values), "status"
        )
        if status_param:
            qs = qs.filter(status=status_param)
        prio = validate_enum_param(
            self.request.query_params.get("priority"), set(Announcement.Priority.values), "priority"
        )
        if prio:
            qs = qs.filter(priority=prio)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(summary__icontains=search))
        return qs.order_by("-updated_at")

    def perform_create(self, serializer):
        ann = serializer.save(author=self.request.user)
        if ann.status == Announcement.Status.PUBLISHED and ann.published_at is None:
            ann.published_at = timezone.now()
            ann.save(update_fields=["published_at"])
            _notify_announcement_audience(ann)
        audit_action(
            self.request,
            "announcement.create",
            "Announcement",
            target_id=ann.id,
            target_label=ann.title,
        )


class AdminAnnouncementDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAdmin]
    serializer_class = AnnouncementSerializer
    queryset = Announcement.objects.select_related("author").all()

    def perform_update(self, serializer):
        was_published = serializer.instance.status == Announcement.Status.PUBLISHED
        ann = serializer.save()
        if not was_published and ann.status == Announcement.Status.PUBLISHED:
            if ann.published_at is None:
                ann.published_at = timezone.now()
                ann.save(update_fields=["published_at"])
            _notify_announcement_audience(ann)
        audit_action(
            self.request,
            "announcement.update",
            "Announcement",
            target_id=ann.id,
            target_label=ann.title,
        )


class AdminAnnouncementPublishView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        ann = generics.get_object_or_404(Announcement, pk=pk)
        was_published = ann.status == Announcement.Status.PUBLISHED
        ann.status = Announcement.Status.PUBLISHED
        if ann.published_at is None:
            ann.published_at = timezone.now()
        ann.save(update_fields=["status", "published_at", "updated_at"])
        if not was_published:
            _notify_announcement_audience(ann)
        audit_action(
            request,
            "announcement.publish",
            "Announcement",
            target_id=ann.id,
            target_label=ann.title,
        )
        return Response(AnnouncementSerializer(ann).data)


class AdminAnnouncementArchiveView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        ann = generics.get_object_or_404(Announcement, pk=pk)
        ann.status = Announcement.Status.ARCHIVED
        ann.save(update_fields=["status", "updated_at"])
        audit_action(
            request,
            "announcement.archive",
            "Announcement",
            target_id=ann.id,
            target_label=ann.title,
        )
        return Response(AnnouncementSerializer(ann).data)


class FacultyAnnouncementListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsFaculty]
    serializer_class = FacultyAnnouncementSerializer

    def get_queryset(self):
        user = self.request.user
        visible_to_faculty = Q(
            status=Announcement.Status.PUBLISHED,
            audience__in=[Announcement.Audience.ALL, Announcement.Audience.FACULTY],
        ) & _active_window_filter()
        qs = (
            Announcement.objects.filter(Q(author=user) | visible_to_faculty)
            .distinct()
            .select_related("author")
        )
        status_param = validate_enum_param(
            self.request.query_params.get("status"), set(Announcement.Status.values), "status"
        )
        if status_param:
            qs = qs.filter(status=status_param)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(summary__icontains=search))
        return qs.order_by("-updated_at")

    def perform_create(self, serializer):
        ann = serializer.save(author=self.request.user)
        if ann.status == Announcement.Status.PUBLISHED and ann.published_at is None:
            ann.published_at = timezone.now()
            ann.save(update_fields=["published_at"])
            _notify_announcement_audience(ann)
        audit_action(
            self.request,
            f"announcement.{ann.status.lower() if ann.status != 'DRAFT' else 'save'}",
            "Announcement",
            target_id=ann.id,
            target_label=ann.title,
        )


class FacultyAnnouncementDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsFaculty]
    serializer_class = FacultyAnnouncementSerializer

    def get_queryset(self):
        return Announcement.objects.filter(author=self.request.user).select_related("author")

    def perform_update(self, serializer):
        was_published = serializer.instance.status == Announcement.Status.PUBLISHED
        ann = serializer.save()
        if not was_published and ann.status == Announcement.Status.PUBLISHED:
            if ann.published_at is None:
                ann.published_at = timezone.now()
                ann.save(update_fields=["published_at"])
            _notify_announcement_audience(ann)
        audit_action(
            self.request,
            "announcement.update",
            "Announcement",
            target_id=ann.id,
            target_label=ann.title,
        )
