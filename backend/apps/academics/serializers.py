"""
Serializers for academic structure endpoints.
"""
from django.db import transaction
from rest_framework import serializers

from academics.models import (
    AcademicClass,
    ClassEnrollment,
    ClassSubject,
    Department,
    FacultyAssignment,
    Subject,
)
from accounts.models import FacultyProfile, StudentProfile
from common.serializers import UTCModelSerializer, to_ref


class DepartmentSerializer(UTCModelSerializer):
    class_count = serializers.SerializerMethodField()
    subject_count = serializers.SerializerMethodField()
    faculty_count = serializers.SerializerMethodField()

    class Meta:
        model = Department
        fields = [
            "id",
            "name",
            "code",
            "description",
            "is_active",
            "class_count",
            "subject_count",
            "faculty_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_active", "created_at", "updated_at"]
        validators = []

    def get_class_count(self, obj):
        return getattr(obj, "annotated_class_count", None) or obj.classes.count()

    def get_subject_count(self, obj):
        return getattr(obj, "annotated_subject_count", None) or obj.subjects.count()

    def get_faculty_count(self, obj):
        return getattr(obj, "annotated_faculty_count", None) or obj.faculty_members.count()

    def validate_code(self, value):
        code = value.strip().upper()
        qs = Department.objects.filter(code__iexact=code)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("This department code already exists.")
        return code

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("Name is required.")
        return value.strip()


class AcademicClassSerializer(UTCModelSerializer):
    department = serializers.SerializerMethodField()
    department_id = serializers.PrimaryKeyRelatedField(
        queryset=Department.objects.all(),
        source="department",
        write_only=True,
    )
    student_count = serializers.SerializerMethodField()
    subject_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        write_only=True,
    )

    class Meta:
        model = AcademicClass
        fields = [
            "id",
            "name",
            "department",
            "department_id",
            "course",
            "semester",
            "academic_year",
            "student_count",
            "is_active",
            "subject_ids",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_active", "created_at", "updated_at"]
        validators = []

    def get_department(self, obj):
        return to_ref(obj.department)

    def get_student_count(self, obj):
        return getattr(obj, "annotated_student_count", None) or obj.students.count()

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["subject_ids"] = [str(sid) for sid in instance.subjects.values_list("id", flat=True)]
        return data

    def validate(self, attrs):
        name = (attrs.get("name") or (self.instance.name if self.instance else "")).strip()
        year = (attrs.get("academic_year") or (self.instance.academic_year if self.instance else "")).strip()
        if not name:
            raise serializers.ValidationError({"name": ["Class name is required."]})
        if not year:
            raise serializers.ValidationError({"academic_year": ["Academic year is required."]})
        qs = AcademicClass.objects.filter(name__iexact=name, academic_year=year)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                {"name": ["A class with this name already exists for this academic year."]}
            )
        attrs["name"] = name
        attrs["academic_year"] = year
        return attrs

    def _sync_subjects(self, cls, subject_ids):
        if subject_ids is None:
            return
        subjects = list(Subject.objects.filter(id__in=subject_ids))
        if len(subjects) != len(set(subject_ids)):
            raise serializers.ValidationError({"subject_ids": ["One or more subjects do not exist."]})
        ClassSubject.objects.filter(academic_class=cls).exclude(subject_id__in=subject_ids).delete()
        existing = set(
            ClassSubject.objects.filter(academic_class=cls).values_list("subject_id", flat=True)
        )
        for s in subjects:
            if s.id not in existing:
                ClassSubject.objects.create(academic_class=cls, subject=s)

    @transaction.atomic
    def create(self, validated_data):
        subject_ids = validated_data.pop("subject_ids", [])
        cls = AcademicClass.objects.create(**validated_data)
        self._sync_subjects(cls, subject_ids)
        return cls

    @transaction.atomic
    def update(self, instance, validated_data):
        subject_ids = validated_data.pop("subject_ids", None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        if subject_ids is not None:
            self._sync_subjects(instance, subject_ids)
        return instance


class SubjectSerializer(UTCModelSerializer):
    department = serializers.SerializerMethodField()
    department_id = serializers.PrimaryKeyRelatedField(
        queryset=Department.objects.all(),
        source="department",
        write_only=True,
    )
    class_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        write_only=True,
    )
    faculty_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        write_only=True,
    )

    class Meta:
        model = Subject
        fields = [
            "id",
            "name",
            "code",
            "department",
            "department_id",
            "semester",
            "credits",
            "class_ids",
            "faculty_ids",
            "is_active",
            "description",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_active", "created_at", "updated_at"]
        validators = []

    def get_department(self, obj):
        return to_ref(obj.department)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["class_ids"] = [
            str(cid) for cid in instance.class_subjects.values_list("academic_class_id", flat=True)
        ]
        data["faculty_ids"] = [
            str(fid)
            for fid in instance.faculty_assignments.filter(is_active=True)
            .values_list("faculty_id", flat=True)
            .distinct()
        ]
        return data

    def validate_code(self, value):
        code = value.strip().upper()
        qs = Subject.objects.filter(code__iexact=code)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("This subject code already exists.")
        return code

    def _sync_links(self, subject, class_ids, faculty_ids):
        if class_ids is not None:
            classes = list(AcademicClass.objects.filter(id__in=class_ids))
            if len(classes) != len(set(class_ids)):
                raise serializers.ValidationError({"class_ids": ["One or more classes do not exist."]})
            ClassSubject.objects.filter(subject=subject).exclude(academic_class_id__in=class_ids).delete()
            existing = set(
                ClassSubject.objects.filter(subject=subject).values_list("academic_class_id", flat=True)
            )
            for cls in classes:
                if cls.id not in existing:
                    ClassSubject.objects.create(academic_class=cls, subject=subject)

        if faculty_ids is not None:
            faculties = list(FacultyProfile.objects.filter(user_id__in=faculty_ids))
            if len(faculties) != len(set(faculty_ids)):
                raise serializers.ValidationError({"faculty_ids": ["One or more faculty profiles do not exist."]})
            target_classes = list(
                AcademicClass.objects.filter(
                    id__in=subject.class_subjects.values_list("academic_class_id", flat=True)
                )
            )
            FacultyAssignment.objects.filter(subject=subject).exclude(faculty_id__in=faculty_ids).update(
                is_active=False
            )
            for fp in faculties:
                for cls in target_classes:
                    FacultyAssignment.objects.update_or_create(
                        faculty=fp,
                        subject=subject,
                        academic_class=cls,
                        academic_year=cls.academic_year,
                        defaults={"is_active": True},
                    )

    @transaction.atomic
    def create(self, validated_data):
        class_ids = validated_data.pop("class_ids", [])
        faculty_ids = validated_data.pop("faculty_ids", [])
        subject = Subject.objects.create(**validated_data)
        self._sync_links(subject, class_ids, faculty_ids)
        return subject

    @transaction.atomic
    def update(self, instance, validated_data):
        class_ids = validated_data.pop("class_ids", None)
        faculty_ids = validated_data.pop("faculty_ids", None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        self._sync_links(instance, class_ids, faculty_ids)
        return instance


class StudentAssignmentInputSerializer(serializers.Serializer):
    student_ids = serializers.ListField(child=serializers.UUIDField(), allow_empty=False)
    academic_class_id = serializers.UUIDField()
    academic_year = serializers.CharField(max_length=20)


class FacultyAssignmentItemSerializer(serializers.Serializer):
    faculty_id = serializers.UUIDField()
    subject_id = serializers.UUIDField()
    academic_class_id = serializers.UUIDField()
    academic_year = serializers.CharField(max_length=20)
