"""
Serializers for authentication, password management, profiles, and admin user management.
"""
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from accounts.models import FacultyProfile, StudentProfile
from common.serializers import UTCModelSerializer, to_ref

User = get_user_model()


class AuthUserSerializer(UTCModelSerializer):
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "status",
        ]
        read_only_fields = fields


class LoginInputSerializer(serializers.Serializer):
    username_or_email = serializers.CharField()
    password = serializers.CharField(write_only=True)
    portal = serializers.ChoiceField(choices=User.Role.choices)


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)


def validate_password_strength(password, user=None, field_name="new_password"):
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError({field_name: list(exc.messages)})


class StudentProfileSerializer(serializers.Serializer):
    id = serializers.UUIDField(source="user_id", read_only=True)
    user = serializers.SerializerMethodField()
    roll_number = serializers.CharField(read_only=True)
    department = serializers.SerializerMethodField()
    course = serializers.CharField(read_only=True)
    academic_class = serializers.SerializerMethodField()
    academic_year = serializers.CharField(read_only=True)
    phone = serializers.CharField(max_length=20, allow_blank=True, required=False)
    address = serializers.CharField(allow_blank=True, required=False)

    def get_user(self, obj):
        return {
            "id": str(obj.user.id),
            "full_name": obj.user.full_name,
            "email": obj.user.email,
        }

    def get_department(self, obj):
        return to_ref(obj.department)

    def get_academic_class(self, obj):
        if not obj.academic_class:
            return None
        return {
            "id": str(obj.academic_class.id),
            "name": obj.academic_class.name,
            "semester": obj.academic_class.semester,
        }


class StudentProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentProfile
        fields = ["phone", "address"]


class FacultyProfileSerializer(serializers.Serializer):
    id = serializers.UUIDField(source="user_id", read_only=True)
    user = serializers.SerializerMethodField()
    employee_id = serializers.CharField(read_only=True)
    department = serializers.SerializerMethodField()
    designation = serializers.CharField(read_only=True, allow_null=True)
    phone = serializers.CharField(max_length=20, allow_blank=True, required=False)
    office = serializers.CharField(max_length=100, allow_blank=True, required=False)
    assignments = serializers.SerializerMethodField()

    def get_user(self, obj):
        return {
            "id": str(obj.user.id),
            "full_name": obj.user.full_name,
            "email": obj.user.email,
        }

    def get_department(self, obj):
        return to_ref(obj.department)

    def get_assignments(self, obj):
        active_assignments = obj.assignments.filter(is_active=True).select_related(
            "subject", "academic_class"
        )
        return [
            {
                "subject": to_ref(a.subject),
                "academic_class": to_ref(a.academic_class, include_code=False),
            }
            for a in active_assignments
        ]


class FacultyProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = FacultyProfile
        fields = ["phone", "office"]


class AdminProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["phone"]
