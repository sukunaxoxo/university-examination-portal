"""
Read-only AuditLog views for Admin. Append-only: no create/update/delete routes exist.
"""
from datetime import datetime, time

from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import generics

from audit.models import AuditLog
from audit.serializers import AuditLogSerializer
from common.permissions import IsAdmin
from common.utils import validate_date_param, validate_enum_param


class AdminAuditLogListView(generics.ListAPIView):
    permission_classes = [IsAdmin]
    serializer_class = AuditLogSerializer

    def get_queryset(self):
        qs = AuditLog.objects.select_related("actor").all()

        actor_role = validate_enum_param(
            self.request.query_params.get("actor_role"),
            {"STUDENT", "FACULTY", "ADMIN", "SYSTEM"},
            "actor_role",
        )
        if actor_role:
            qs = qs.filter(actor_role=actor_role)

        outcome = validate_enum_param(
            self.request.query_params.get("outcome"),
            {"SUCCESS", "DENIED", "FAILED"},
            "outcome",
        )
        if outcome:
            qs = qs.filter(outcome=outcome)

        target_type = (self.request.query_params.get("target_type") or "").strip()
        if target_type and target_type != "ALL":
            qs = qs.filter(target_type__iexact=target_type)

        date_from = validate_date_param(self.request.query_params.get("date_from"), "date_from")
        if date_from is not None:
            if not isinstance(date_from, datetime):
                date_from = timezone.make_aware(datetime.combine(date_from, time.min))
            qs = qs.filter(created_at__gte=date_from)

        date_to = validate_date_param(self.request.query_params.get("date_to"), "date_to")
        if date_to is not None:
            if not isinstance(date_to, datetime):
                date_to = timezone.make_aware(datetime.combine(date_to, time.max))
            qs = qs.filter(created_at__lte=date_to)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(action__icontains=search)
                | Q(target_label__icontains=search)
                | Q(target_type__icontains=search)
                | Q(actor__first_name__icontains=search)
                | Q(actor__last_name__icontains=search)
                | Q(actor__username__icontains=search)
                | Q(ip_address__icontains=search)
            )
        return qs.order_by("-created_at")
