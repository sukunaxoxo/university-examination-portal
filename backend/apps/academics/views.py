"""
Academic structure views for Admin, Faculty, and Student portals.
"""
from django.apps import apps as django_apps
from django.db import transaction
from django.db.models import Count, Q
from rest_framework import exceptions, generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from academics.models import (
    AcademicClass,
    ClassEnrollment,
    Department,
    FacultyAssignment,
    Subject,
)
from academics.serializers import (
    AcademicClassSerializer,
    DepartmentSerializer,
    FacultyAssignmentItemSerializer,
    StudentAssignmentInputSerializer,
    SubjectSerializer,
)
from accounts.models import FacultyProfile, StudentProfile
from common.audit import audit_action
from common.exceptions import InUseError
from common.permissions import IsAdmin, IsFaculty, IsStudent
from common.serializers import to_ref
from common.utils import validate_enum_param, validate_int_param, validate_uuid_param


def _get_examination_model():
    try:
        return django_apps.get_model("examinations", "Examination")
    except LookupError:
        return None


class AdminDepartmentListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdmin]
    serializer_class = DepartmentSerializer

    def get_queryset(self):
        qs = Department.objects.annotate(
            annotated_class_count=Count("classes", distinct=True),
            annotated_subject_count=Count("subjects", distinct=True),
            annotated_faculty_count=Count("faculty_members", distinct=True),
        )
        status_param = validate_enum_param(
            self.request.query_params.get("status"), {"ACTIVE", "INACTIVE"}, "status"
        )
        if status_param == "ACTIVE":
            qs = qs.filter(is_active=True)
        elif status_param == "INACTIVE":
            qs = qs.filter(is_active=False)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        return qs.order_by("name")

    def perform_create(self, serializer):
        dept = serializer.save()
        audit_action(
            self.request,
            "department.create",
            "Department",
            target_id=dept.id,
            target_label=dept.name,
        )


class AdminDepartmentDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAdmin]
    serializer_class = DepartmentSerializer
    queryset = Department.objects.all()

    def perform_update(self, serializer):
        dept = serializer.save()
        audit_action(
            self.request,
            "department.update",
            "Department",
            target_id=dept.id,
            target_label=dept.name,
        )


class AdminDepartmentArchiveView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        dept = generics.get_object_or_404(Department, pk=pk)
        if dept.is_active and dept.classes.filter(is_active=True).exists():
            raise InUseError("This department has active classes. Archive them first.")
        dept.is_active = not dept.is_active
        dept.save(update_fields=["is_active", "updated_at"])
        audit_action(
            request,
            "department.restore" if dept.is_active else "department.archive",
            "Department",
            target_id=dept.id,
            target_label=dept.name,
        )
        return Response(DepartmentSerializer(dept).data)


class AdminClassListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdmin]
    serializer_class = AcademicClassSerializer

    def get_queryset(self):
        qs = AcademicClass.objects.select_related("department").annotate(
            annotated_student_count=Count("students", distinct=True)
        )
        dept_id = validate_uuid_param(self.request.query_params.get("department"), "department")
        if dept_id:
            qs = qs.filter(department_id=dept_id)
        sem = validate_int_param(self.request.query_params.get("semester"), "semester", 1, 16)
        if sem is not None:
            qs = qs.filter(semester=sem)
        status_param = validate_enum_param(
            self.request.query_params.get("status"), {"ACTIVE", "INACTIVE"}, "status"
        )
        if status_param == "ACTIVE":
            qs = qs.filter(is_active=True)
        elif status_param == "INACTIVE":
            qs = qs.filter(is_active=False)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(course__icontains=search))
        return qs.order_by("name")

    def perform_create(self, serializer):
        cls = serializer.save()
        audit_action(
            self.request,
            "class.create",
            "AcademicClass",
            target_id=cls.id,
            target_label=cls.name,
        )


class AdminClassDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAdmin]
    serializer_class = AcademicClassSerializer
    queryset = AcademicClass.objects.select_related("department").all()

    def perform_update(self, serializer):
        cls = serializer.save()
        audit_action(
            self.request,
            "class.update",
            "AcademicClass",
            target_id=cls.id,
            target_label=cls.name,
        )


class AdminClassArchiveView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        cls = generics.get_object_or_404(AcademicClass, pk=pk)
        exam_model = _get_examination_model()
        if cls.is_active and exam_model is not None:
            has_active_exams = exam_model.objects.filter(
                assignments__academic_class=cls,
                status__in=["SCHEDULED", "LIVE"],
            ).exists()
            if has_active_exams:
                raise InUseError("This class has scheduled or live examinations.")
        cls.is_active = not cls.is_active
        cls.save(update_fields=["is_active", "updated_at"])
        audit_action(
            request,
            "class.restore" if cls.is_active else "class.archive",
            "AcademicClass",
            target_id=cls.id,
            target_label=cls.name,
        )
        return Response(AcademicClassSerializer(cls).data)


class AdminSubjectListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdmin]
    serializer_class = SubjectSerializer

    def get_queryset(self):
        qs = Subject.objects.select_related("department")
        dept_id = validate_uuid_param(self.request.query_params.get("department"), "department")
        if dept_id:
            qs = qs.filter(department_id=dept_id)
        status_param = validate_enum_param(
            self.request.query_params.get("status"), {"ACTIVE", "INACTIVE"}, "status"
        )
        if status_param == "ACTIVE":
            qs = qs.filter(is_active=True)
        elif status_param == "INACTIVE":
            qs = qs.filter(is_active=False)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        return qs.order_by("code")

    def perform_create(self, serializer):
        subj = serializer.save()
        audit_action(
            self.request,
            "subject.create",
            "Subject",
            target_id=subj.id,
            target_label=subj.name,
        )


class AdminSubjectDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAdmin]
    serializer_class = SubjectSerializer
    queryset = Subject.objects.select_related("department").all()

    def perform_update(self, serializer):
        subj = serializer.save()
        audit_action(
            self.request,
            "subject.update",
            "Subject",
            target_id=subj.id,
            target_label=subj.name,
        )


class AdminSubjectArchiveView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        subj = generics.get_object_or_404(Subject, pk=pk)
        exam_model = _get_examination_model()
        if subj.is_active and exam_model is not None:
            in_exams = exam_model.objects.filter(subject=subj).exclude(status="CANCELLED").exists()
            if in_exams:
                raise InUseError("This subject is referenced by examinations and records.")
        subj.is_active = not subj.is_active
        subj.save(update_fields=["is_active", "updated_at"])
        audit_action(
            request,
            "subject.restore" if subj.is_active else "subject.archive",
            "Subject",
            target_id=subj.id,
            target_label=subj.name,
        )
        return Response(SubjectSerializer(subj).data)


class AdminStudentBulkAssignView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request):
        serializer = StudentAssignmentInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        cls = generics.get_object_or_404(AcademicClass, pk=data["academic_class_id"])
        academic_year = data["academic_year"]
        results = []

        for student_id in data["student_ids"]:
            profile = (
                StudentProfile.objects.select_related("user", "department")
                .filter(user_id=student_id)
                .first()
            )
            if not profile:
                results.append(
                    {"id": str(student_id), "name": str(student_id), "ok": False, "message": "Not found"}
                )
                continue
            if profile.user.status != "ACTIVE":
                results.append(
                    {
                        "id": str(student_id),
                        "name": profile.user.full_name,
                        "ok": False,
                        "message": f"Account is {profile.user.status.lower()}",
                    }
                )
                continue
            if profile.department_id != cls.department_id:
                results.append(
                    {
                        "id": str(student_id),
                        "name": profile.user.full_name,
                        "ok": False,
                        "message": "Class belongs to another department",
                    }
                )
                continue

            with transaction.atomic():
                ClassEnrollment.objects.update_or_create(
                    student=profile,
                    academic_class=cls,
                    academic_year=academic_year,
                    defaults={"status": ClassEnrollment.Status.ACTIVE},
                )
                profile.academic_class = cls
                profile.semester = cls.semester
                profile.academic_year = academic_year
                profile.course = cls.course
                profile.save(update_fields=["academic_class", "semester", "academic_year", "course"])

            results.append(
                {
                    "id": str(student_id),
                    "name": profile.user.full_name,
                    "ok": True,
                    "message": f"Assigned to {cls.name}",
                }
            )

        audit_action(
            request,
            "assignment.students",
            "AcademicClass",
            target_id=cls.id,
            target_label=cls.name,
            metadata={"count": sum(1 for r in results if r["ok"])},
        )
        return Response(results, status=status.HTTP_200_OK)


class AdminFacultyAssignView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request):
        serializer = FacultyAssignmentItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        faculty = generics.get_object_or_404(FacultyProfile, user_id=d["faculty_id"])
        subject = generics.get_object_or_404(Subject, pk=d["subject_id"])
        cls = generics.get_object_or_404(AcademicClass, pk=d["academic_class_id"])

        if faculty.department_id != subject.department_id:
            raise exceptions.ValidationError(
                {"subject_id": ["Faculty member and subject must belong to the same department."]}
            )

        assignment, _ = FacultyAssignment.objects.update_or_create(
            faculty=faculty,
            subject=subject,
            academic_class=cls,
            academic_year=d["academic_year"],
            defaults={"is_active": True},
        )
        audit_action(
            request,
            "assignment.faculty",
            "FacultyAssignment",
            target_id=assignment.id,
            target_label=f"{faculty.user.full_name} -> {subject.code} / {cls.name}",
        )
        return Response(
            {
                "id": str(assignment.id),
                "faculty_id": str(faculty.pk),
                "subject": to_ref(subject),
                "academic_class": to_ref(cls, include_code=False),
                "academic_year": assignment.academic_year,
                "is_active": assignment.is_active,
            },
            status=status.HTTP_200_OK,
        )


class FacultySubjectListView(APIView):
    permission_classes = [IsFaculty]

    def get(self, request):
        subject_ids = (
            FacultyAssignment.objects.filter(faculty_id=request.user.id, is_active=True)
            .values_list("subject_id", flat=True)
            .distinct()
        )
        subjects = Subject.objects.filter(id__in=subject_ids, is_active=True).order_by("code")
        return Response([to_ref(s) for s in subjects])


class FacultyClassListView(APIView):
    permission_classes = [IsFaculty]

    def get(self, request):
        assignments = (
            FacultyAssignment.objects.filter(faculty_id=request.user.id, is_active=True)
            .select_related("academic_class")
        )
        class_map = {}
        for a in assignments:
            cid = str(a.academic_class_id)
            if cid not in class_map:
                class_map[cid] = {
                    "id": cid,
                    "name": a.academic_class.name,
                    "subject_ids": [],
                }
            sid = str(a.subject_id)
            if sid not in class_map[cid]["subject_ids"]:
                class_map[cid]["subject_ids"].append(sid)
        return Response(list(class_map.values()))


class StudentSubjectListView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        profile = getattr(request.user, "student_profile", None)
        if not profile or not profile.academic_class_id:
            return Response([])
        subjects = Subject.objects.filter(
            class_subjects__academic_class_id=profile.academic_class_id,
            is_active=True,
        ).order_by("code")
        return Response([to_ref(s) for s in subjects])
