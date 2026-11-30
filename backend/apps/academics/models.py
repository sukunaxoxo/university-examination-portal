"""
Academic structure models: Department, AcademicClass, Subject, ClassSubject,
ClassEnrollment, and FacultyAssignment.
"""
import uuid

from django.db import models


class Department(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=20, unique=True)
    description = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "academics_department"
        ordering = ["name"]
        indexes = [
            models.Index(fields=["code"], name="academics_dept_code_idx"),
            models.Index(fields=["is_active"], name="academics_dept_active_idx"),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"


class Subject(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=20, unique=True)
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name="subjects",
    )
    description = models.TextField(blank=True, default="")
    credits = models.PositiveSmallIntegerField(null=True, blank=True)
    semester = models.PositiveSmallIntegerField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "academics_subject"
        ordering = ["code"]
        indexes = [
            models.Index(fields=["department"], name="academics_subj_dept_idx"),
            models.Index(fields=["is_active"], name="academics_subj_active_idx"),
        ]

    def __str__(self):
        return f"{self.code} - {self.name}"


class AcademicClass(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=100)
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name="classes",
    )
    course = models.CharField(max_length=100)
    semester = models.PositiveSmallIntegerField()
    academic_year = models.CharField(max_length=20)
    subjects = models.ManyToManyField(
        Subject,
        through="ClassSubject",
        related_name="classes",
        blank=True,
    )
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "academics_academic_class"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["name", "academic_year"],
                name="academics_unique_class_name_year",
            )
        ]
        indexes = [
            models.Index(fields=["department"], name="academics_cls_dept_idx"),
            models.Index(fields=["academic_year"], name="academics_cls_year_idx"),
            models.Index(fields=["is_active"], name="academics_cls_active_idx"),
        ]

    def __str__(self):
        return f"{self.name} ({self.academic_year})"


class ClassSubject(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    academic_class = models.ForeignKey(
        AcademicClass,
        on_delete=models.CASCADE,
        related_name="class_subjects",
    )
    subject = models.ForeignKey(
        Subject,
        on_delete=models.CASCADE,
        related_name="class_subjects",
    )

    class Meta:
        db_table = "academics_class_subject"
        constraints = [
            models.UniqueConstraint(
                fields=["academic_class", "subject"],
                name="academics_unique_class_subject",
            )
        ]
        indexes = [
            models.Index(fields=["academic_class"], name="academics_cs_class_idx"),
            models.Index(fields=["subject"], name="academics_cs_subject_idx"),
        ]


class ClassEnrollment(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        INACTIVE = "INACTIVE", "Inactive"
        TRANSFERRED = "TRANSFERRED", "Transferred"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(
        "accounts.StudentProfile",
        on_delete=models.CASCADE,
        related_name="enrollments",
    )
    academic_class = models.ForeignKey(
        AcademicClass,
        on_delete=models.PROTECT,
        related_name="enrollments",
    )
    academic_year = models.CharField(max_length=20)
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
    )
    enrolled_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "academics_class_enrollment"
        constraints = [
            models.UniqueConstraint(
                fields=["student", "academic_class", "academic_year"],
                name="academics_unique_student_class_year",
            )
        ]
        indexes = [
            models.Index(fields=["student"], name="academics_enr_student_idx"),
            models.Index(fields=["academic_class"], name="academics_enr_class_idx"),
        ]


class FacultyAssignment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    faculty = models.ForeignKey(
        "accounts.FacultyProfile",
        on_delete=models.CASCADE,
        related_name="assignments",
    )
    subject = models.ForeignKey(
        Subject,
        on_delete=models.PROTECT,
        related_name="faculty_assignments",
    )
    academic_class = models.ForeignKey(
        AcademicClass,
        on_delete=models.PROTECT,
        related_name="faculty_assignments",
    )
    academic_year = models.CharField(max_length=20)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "academics_faculty_assignment"
        constraints = [
            models.UniqueConstraint(
                fields=["faculty", "subject", "academic_class", "academic_year"],
                name="academics_unique_faculty_assignment",
            )
        ]
        indexes = [
            models.Index(fields=["faculty"], name="academics_fa_faculty_idx"),
            models.Index(fields=["subject"], name="academics_fa_subject_idx"),
            models.Index(fields=["academic_class"], name="academics_fa_class_idx"),
        ]
