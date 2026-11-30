"""
Accounts models.

Full implementation arrives in task 2.1/2.2. For the scaffold we provide a
minimal custom user so AUTH_USER_MODEL resolves and the project runs.
"""
import uuid

from django.contrib.auth.models import (
    AbstractBaseUser,
    BaseUserManager,
    PermissionsMixin,
)
from django.db import models


class UserManager(BaseUserManager):
    """Manager for the custom User model."""

    use_in_migrations = True

    def create_user(self, username, email, password=None, **extra_fields):
        if not username:
            raise ValueError("The username must be set")
        if not email:
            raise ValueError("The email must be set")
        email = self.normalize_email(email)
        user = self.model(username=username, email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, username, email, password=None, **extra_fields):
        extra_fields.setdefault("role", "ADMIN")
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        extra_fields.setdefault("status", "ACTIVE")
        return self.create_user(username, email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """
    Custom user model with UUID primary key, role-based access, and status tracking.
    
    Extends Django's AbstractBaseUser and PermissionsMixin to provide authentication
    and authorization functionality with additional fields for role and status management.
    """

    class Role(models.TextChoices):
        STUDENT = "STUDENT", "Student"
        FACULTY = "FACULTY", "Faculty"
        ADMIN = "ADMIN", "Admin"

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        PENDING = "PENDING", "Pending"
        SUSPENDED = "SUSPENDED", "Suspended"
        DEACTIVATED = "DEACTIVATED", "Deactivated"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=150, unique=True)
    email = models.EmailField(unique=True)
    first_name = models.CharField(max_length=150, blank=True)
    last_name = models.CharField(max_length=150, blank=True)
    role = models.CharField(max_length=10, choices=Role.choices, db_index=True)
    status = models.CharField(
        max_length=15, choices=Status.choices, default=Status.ACTIVE, db_index=True
    )
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    is_superuser = models.BooleanField(default=False)
    phone = models.CharField(max_length=20, blank=True, default="")
    date_joined = models.DateTimeField(auto_now_add=True)
    last_login = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = ["email", "role"]

    class Meta:
        db_table = "accounts_user"
        verbose_name = "User"
        verbose_name_plural = "Users"
        indexes = [
            models.Index(fields=["role"], name="accounts_user_role_idx"),
            models.Index(fields=["status"], name="accounts_user_status_idx"),
        ]

    def __str__(self):
        return f"{self.username} ({self.get_role_display()})"

    @property
    def full_name(self):
        """Return the full name of the user."""
        return f"{self.first_name} {self.last_name}".strip() or self.username


class StudentProfile(models.Model):
    """
    Student-specific profile information.
    
    Extends the base User model with student-specific fields including academic
    information, enrollment details, and contact information.
    """
    
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="student_profile",
        primary_key=True
    )
    roll_number = models.CharField(max_length=50, unique=True, db_index=True)
    department = models.ForeignKey(
        "academics.Department",
        on_delete=models.PROTECT,
        related_name="students"
    )
    course = models.CharField(max_length=100)
    academic_class = models.ForeignKey(
        "academics.AcademicClass",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="students"
    )
    semester = models.PositiveSmallIntegerField()
    academic_year = models.CharField(max_length=20)
    phone = models.CharField(max_length=20, blank=True)
    address = models.TextField(blank=True)
    
    class Meta:
        db_table = "accounts_student_profile"
        verbose_name = "Student Profile"
        verbose_name_plural = "Student Profiles"
        indexes = [
            models.Index(fields=["roll_number"], name="student_roll_number_idx"),
            models.Index(fields=["department"], name="student_department_idx"),
            models.Index(fields=["academic_class"], name="student_class_idx"),
        ]
    
    def __str__(self):
        return f"{self.user.full_name} - {self.roll_number}"


class FacultyProfile(models.Model):
    """
    Faculty-specific profile information.
    
    Extends the base User model with faculty-specific fields including employment
    details, department assignment, and office information.
    """
    
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="faculty_profile",
        primary_key=True
    )
    employee_id = models.CharField(max_length=50, unique=True, db_index=True)
    department = models.ForeignKey(
        "academics.Department",
        on_delete=models.PROTECT,
        related_name="faculty_members"
    )
    designation = models.CharField(max_length=100, blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True)
    office = models.CharField(max_length=100, blank=True)
    
    class Meta:
        db_table = "accounts_faculty_profile"
        verbose_name = "Faculty Profile"
        verbose_name_plural = "Faculty Profiles"
        indexes = [
            models.Index(fields=["employee_id"], name="faculty_employee_id_idx"),
            models.Index(fields=["department"], name="faculty_department_idx"),
        ]
    
    def __str__(self):
        return f"{self.user.full_name} - {self.employee_id}"
