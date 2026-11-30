"""
Serializers and views for Admin User Management and Role Profiles.
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Q
from django.conf import settings
from django.utils import timezone
from django.utils.crypto import get_random_string
from rest_framework import exceptions, generics, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from academics.models import AcademicClass, ClassEnrollment, Department, FacultyAssignment, Subject
from accounts.models import FacultyProfile, StudentProfile
from accounts.serializers import (
    AdminProfileUpdateSerializer,
    FacultyProfileSerializer,
    FacultyProfileUpdateSerializer,
    StudentProfileSerializer,
    StudentProfileUpdateSerializer,
)
from attempts.models import ExamAttempt
from audit.models import AuditLog
from audit.serializers import AuditLogSerializer
from common.audit import audit_action
from common.exceptions import ConflictError
from common.models import InstitutionSettings
from common.pagination import StandardResultsPagination
from common.permissions import IsAdmin, IsFaculty, IsStudent
from common.serializers import UTCDateTimeField, to_ref
from common.utils import (
    validate_date_param,
    validate_enum_param,
    validate_int_param,
    validate_ordering_param,
    validate_uuid_param,
)
from notifications.models import Notification

User = get_user_model()


class ManagedUserSerializer(serializers.Serializer):
    def to_representation(self, user):
        utc = UTCDateTimeField()
        sp = getattr(user, "student_profile", None)
        fp = getattr(user, "faculty_profile", None)

        identifier = ""
        dept = None
        cls = None
        course = None
        semester = None
        academic_year = None
        designation = None
        assignments = []

        if sp is not None:
            identifier = sp.roll_number
            dept = to_ref(sp.department)
            cls = to_ref(sp.academic_class, include_code=False) if sp.academic_class else None
            course = sp.course
            semester = sp.semester
            academic_year = sp.academic_year
        elif fp is not None:
            identifier = fp.employee_id
            dept = to_ref(fp.department)
            designation = fp.designation
            assignments = [
                {
                    "subject": to_ref(a.subject),
                    "academic_class": to_ref(a.academic_class, include_code=False),
                }
                for a in fp.assignments.filter(is_active=True).select_related(
                    "subject", "academic_class"
                )
            ]
        elif user.role == User.Role.ADMIN:
            identifier = f"ADM-{str(user.id)[:8].upper()}"

        return {
            "id": str(user.id),
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "full_name": user.full_name,
            "role": user.role,
            "status": user.status,
            "identifier": identifier,
            "department": dept,
            "academic_class": cls,
            "course": course,
            "semester": semester,
            "academic_year": academic_year,
            "designation": designation,
            "assignments": assignments,
            "last_login": utc.to_representation(user.last_login),
            "created_at": utc.to_representation(user.created_at),
            "updated_at": utc.to_representation(user.updated_at),
        }


class AdminUserCreateInputSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=["STUDENT", "FACULTY"])
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    username = serializers.CharField(max_length=150)
    identifier = serializers.CharField(max_length=50)
    department_id = serializers.UUIDField()
    class_id = serializers.UUIDField(required=False, allow_null=True)
    course = serializers.CharField(max_length=100, required=False, allow_blank=True, default="B.Tech")
    semester = serializers.IntegerField(required=False, min_value=1, max_value=16, default=1)
    academic_year = serializers.CharField(max_length=20, required=False, default="2026-2027")
    designation = serializers.CharField(max_length=100, required=False, allow_null=True, allow_blank=True)
    assignments = serializers.ListField(
        child=serializers.DictField(), required=False, default=list
    )

    def validate(self, attrs):
        errors = {}
        email = attrs["email"].strip()
        username = attrs["username"].strip()
        identifier = attrs["identifier"].strip()

        if User.objects.filter(email__iexact=email).exists():
            errors["email"] = ["A user with this email already exists."]
        if User.objects.filter(username__iexact=username).exists():
            errors["username"] = ["This username is taken."]
        if attrs["role"] == "STUDENT":
            if StudentProfile.objects.filter(roll_number__iexact=identifier).exists():
                errors["identifier"] = ["This roll number is already registered."]
        else:
            if FacultyProfile.objects.filter(employee_id__iexact=identifier).exists():
                errors["identifier"] = ["This employee ID is already registered."]

        if not Department.objects.filter(pk=attrs["department_id"]).exists():
            errors["department_id"] = ["Department not found."]
        if attrs.get("class_id") and not AcademicClass.objects.filter(pk=attrs["class_id"]).exists():
            errors["class_id"] = ["Academic class not found."]

        if errors:
            raise serializers.ValidationError(errors)

        attrs["email"] = email
        attrs["username"] = username
        attrs["identifier"] = identifier
        return attrs


class AdminUserUpdateInputSerializer(serializers.Serializer):
    class_id = serializers.UUIDField(required=False, allow_null=True)
    academic_year = serializers.CharField(max_length=20, required=False)
    assignments = serializers.ListField(child=serializers.DictField(), required=False)
    status = serializers.ChoiceField(choices=User.Status.choices, required=False)


def _filter_users_queryset(request, forced_role=None):
    qs = User.objects.select_related(
        "student_profile__department",
        "student_profile__academic_class",
        "faculty_profile__department",
    ).prefetch_related(
        "faculty_profile__assignments__subject",
        "faculty_profile__assignments__academic_class",
    )

    if forced_role:
        qs = qs.filter(role=forced_role)
    else:
        role_param = validate_enum_param(
            request.query_params.get("role"), set(User.Role.values), "role"
        )
        if role_param:
            qs = qs.filter(role=role_param)

    status_param = validate_enum_param(
        request.query_params.get("status"), set(User.Status.values), "status"
    )
    if status_param:
        qs = qs.filter(status=status_param)

    dept = validate_uuid_param(request.query_params.get("department"), "department")
    if dept:
        qs = qs.filter(
            Q(student_profile__department_id=dept) | Q(faculty_profile__department_id=dept)
        )

    cls = validate_uuid_param(request.query_params.get("class"), "class")
    if cls:
        qs = qs.filter(student_profile__academic_class_id=cls)

    sem = validate_int_param(request.query_params.get("semester"), "semester", 1, 16)
    if sem is not None:
        qs = qs.filter(student_profile__semester=sem)

    designation = (request.query_params.get("designation") or "").strip()
    if designation and designation != "ALL":
        qs = qs.filter(faculty_profile__designation__iexact=designation)

    created_after = validate_date_param(request.query_params.get("created_after"), "created_after")
    if created_after is not None:
        qs = qs.filter(created_at__gte=created_after)

    search = (request.query_params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(first_name__icontains=search)
            | Q(last_name__icontains=search)
            | Q(email__icontains=search)
            | Q(username__icontains=search)
            | Q(student_profile__roll_number__icontains=search)
            | Q(faculty_profile__employee_id__icontains=search)
        )

    ordering = validate_ordering_param(
        request.query_params.get("ordering"),
        {"full_name", "-full_name", "last_login", "-last_login", "created_at", "-created_at"},
        "full_name",
    )
    if ordering == "full_name":
        qs = qs.order_by("first_name", "last_name")
    elif ordering == "-full_name":
        qs = qs.order_by("-first_name", "-last_name")
    else:
        qs = qs.order_by(ordering)
    return qs


class AdminUserListCreateView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        qs = _filter_users_queryset(request)
        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        return paginator.get_paginated_response(ManagedUserSerializer(page, many=True).data)

    def post(self, request):
        serializer = AdminUserCreateInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        temp_password = get_random_string(14)
        dept = Department.objects.get(pk=d["department_id"])

        with transaction.atomic():
            user = User.objects.create_user(
                username=d["username"],
                email=d["email"],
                password=temp_password,
                first_name=d["first_name"],
                last_name=d["last_name"],
                role=d["role"],
                status=User.Status.ACTIVE,
            )
            if d["role"] == User.Role.STUDENT:
                cls = AcademicClass.objects.get(pk=d["class_id"]) if d.get("class_id") else None
                sp = StudentProfile.objects.create(
                    user=user,
                    roll_number=d["identifier"],
                    department=dept,
                    course=(cls.course if cls else d["course"]),
                    academic_class=cls,
                    semester=(cls.semester if cls else d["semester"]),
                    academic_year=(cls.academic_year if cls else d["academic_year"]),
                )
                if cls:
                    ClassEnrollment.objects.create(
                        student=sp,
                        academic_class=cls,
                        academic_year=sp.academic_year,
                        status=ClassEnrollment.Status.ACTIVE,
                    )
            else:
                fp = FacultyProfile.objects.create(
                    user=user,
                    employee_id=d["identifier"],
                    department=dept,
                    designation=d.get("designation") or None,
                )
                for item in d.get("assignments", []):
                    subj = generics.get_object_or_404(Subject, pk=item["subject_id"])
                    cls = generics.get_object_or_404(AcademicClass, pk=item["class_id"])
                    FacultyAssignment.objects.get_or_create(
                        faculty=fp,
                        subject=subj,
                        academic_class=cls,
                        academic_year=cls.academic_year,
                        defaults={"is_active": True},
                    )

        send_mail(
            subject="Your University Examination Portal Account",
            message=f"Hello {user.full_name},\nAn account has been created for you ({user.username}).",
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=True,
        )
        audit_action(
            request,
            "user.create",
            "User",
            target_id=user.id,
            target_label=user.full_name,
            metadata={"role": user.role},
        )
        return Response(
            {
                "user": ManagedUserSerializer(user).data,
                "temporary_password": "Issued by email invitation",
            },
            status=status.HTTP_201_CREATED,
        )


class AdminStudentListView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        qs = _filter_users_queryset(request, forced_role=User.Role.STUDENT)
        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        return paginator.get_paginated_response(ManagedUserSerializer(page, many=True).data)


class AdminFacultyListView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        qs = _filter_users_queryset(request, forced_role=User.Role.FACULTY)
        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        return paginator.get_paginated_response(ManagedUserSerializer(page, many=True).data)


class AdminUserDetailView(APIView):
    permission_classes = [IsAdmin]

    def _get_user(self, pk):
        return generics.get_object_or_404(
            User.objects.select_related(
                "student_profile__department",
                "student_profile__academic_class",
                "faculty_profile__department",
            ),
            pk=pk,
        )

    def get(self, request, pk):
        user = self._get_user(pk)
        data = ManagedUserSerializer(user).data
        utc = UTCDateTimeField()
        participation = []
        if user.role == User.Role.STUDENT and hasattr(user, "student_profile"):
            for att in ExamAttempt.objects.filter(student=user.student_profile).select_related(
                "examination"
            ):
                participation.append(
                    {
                        "exam": att.examination.title,
                        "status": att.status,
                        "at": utc.to_representation(att.started_at),
                    }
                )
        logs = AuditLog.objects.filter(
            Q(actor=user) | Q(target_id=str(user.id)) | Q(target_label=user.full_name)
        ).select_related("actor")[:10]
        data["participation"] = participation
        data["audit"] = AuditLogSerializer(logs, many=True).data
        return Response(data)

    def patch(self, request, pk):
        user = self._get_user(pk)
        serializer = AdminUserUpdateInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        with transaction.atomic():
            if user.role == User.Role.STUDENT and hasattr(user, "student_profile"):
                sp = user.student_profile
                if d.get("class_id"):
                    cls = generics.get_object_or_404(AcademicClass, pk=d["class_id"])
                    sp.academic_class = cls
                    sp.semester = cls.semester
                    sp.course = cls.course
                    sp.academic_year = d.get("academic_year") or cls.academic_year
                    ClassEnrollment.objects.update_or_create(
                        student=sp,
                        academic_class=cls,
                        academic_year=sp.academic_year,
                        defaults={"status": ClassEnrollment.Status.ACTIVE},
                    )
                elif d.get("academic_year"):
                    sp.academic_year = d["academic_year"]
                sp.save()

            if user.role == User.Role.FACULTY and hasattr(user, "faculty_profile") and "assignments" in d:
                fp = user.faculty_profile
                FacultyAssignment.objects.filter(faculty=fp).update(is_active=False)
                for item in d["assignments"]:
                    subj = generics.get_object_or_404(Subject, pk=item["subject_id"])
                    cls = generics.get_object_or_404(AcademicClass, pk=item["class_id"])
                    FacultyAssignment.objects.update_or_create(
                        faculty=fp,
                        subject=subj,
                        academic_class=cls,
                        academic_year=cls.academic_year,
                        defaults={"is_active": True},
                    )

            if "status" in d:
                user.status = d["status"]
                user.is_active = d["status"] == User.Status.ACTIVE
                user.save(update_fields=["status", "is_active", "updated_at"])

        audit_action(
            request,
            "user.update",
            "User",
            target_id=user.id,
            target_label=user.full_name,
        )
        return Response(ManagedUserSerializer(self._get_user(pk)).data)


class AdminUserStatusActionView(APIView):
    permission_classes = [IsAdmin]
    target_status = User.Status.ACTIVE

    def post(self, request, pk):
        user = generics.get_object_or_404(User, pk=pk)
        if user.id == request.user.id:
            raise ConflictError("You cannot change the status of your own account.")

        user.status = self.target_status
        user.is_active = self.target_status == User.Status.ACTIVE
        user.save(update_fields=["status", "is_active", "updated_at"])

        action = "user.activate" if self.target_status == User.Status.ACTIVE else "user.deactivate"
        audit_action(request, action, "User", target_id=user.id, target_label=user.full_name)
        Notification.objects.create(
            recipient=user,
            notification_type=Notification.Type.ACCOUNT_NOTICE,
            title="Account status updated",
            message=f"Your account status is now {user.status.lower()}.",
            target_url=f"/{user.role.lower()}/profile",
        )
        return Response(ManagedUserSerializer(user).data)


class StudentProfileView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        return Response(StudentProfileSerializer(request.user.student_profile).data)

    def patch(self, request):
        profile = request.user.student_profile
        serializer = StudentProfileUpdateSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        audit_action(
            request,
            "profile.update",
            "StudentProfile",
            target_id=request.user.id,
            target_label=request.user.full_name,
        )
        return Response(StudentProfileSerializer(profile).data)


class FacultyProfileView(APIView):
    permission_classes = [IsFaculty]

    def get(self, request):
        return Response(FacultyProfileSerializer(request.user.faculty_profile).data)

    def patch(self, request):
        profile = request.user.faculty_profile
        serializer = FacultyProfileUpdateSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        audit_action(
            request,
            "profile.update",
            "FacultyProfile",
            target_id=request.user.id,
            target_label=request.user.full_name,
        )
        return Response(FacultyProfileSerializer(profile).data)


class AdminProfileView(APIView):
    permission_classes = [IsAdmin]

    def _serialize(self, user):
        utc = UTCDateTimeField()
        cfg = InstitutionSettings.get_solo()
        return {
            "id": str(user.id),
            "user": {
                "id": str(user.id),
                "full_name": user.full_name,
                "email": user.email,
            },
            "admin_id": f"ADM-{str(user.id)[:8].upper()}",
            "phone": user.phone,
            "last_login": utc.to_representation(user.last_login) or "",
            "session_expires_at": utc.to_representation(
                timezone.now() + timedelta(minutes=cfg.session_access_minutes)
            ),
        }

    def get(self, request):
        return Response(self._serialize(request.user))

    def patch(self, request):
        serializer = AdminProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        audit_action(
            request,
            "profile.update",
            "AdminProfile",
            target_id=request.user.id,
            target_label=request.user.full_name,
        )
        return Response(self._serialize(request.user))
