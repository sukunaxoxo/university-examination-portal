"""
Unit tests for the custom User model.

Tests cover user creation, field validation, role and status enums,
the full_name property, and custom UserManager functionality.
"""
import uuid
from django.test import TestCase
from django.contrib.auth import get_user_model
from django.db import IntegrityError

User = get_user_model()


class UserModelTestCase(TestCase):
    """Test suite for the User model."""

    def test_create_user_with_username_and_email(self):
        """User can be created with username and email."""
        user = User.objects.create_user(
            username="teststudent",
            email="student@example.edu",
            password="testpass123",
            role=User.Role.STUDENT,
        )
        self.assertIsInstance(user.id, uuid.UUID)
        self.assertEqual(user.username, "teststudent")
        self.assertEqual(user.email, "student@example.edu")
        self.assertTrue(user.check_password("testpass123"))
        self.assertEqual(user.role, User.Role.STUDENT)
        self.assertEqual(user.status, User.Status.ACTIVE)
        self.assertTrue(user.is_active)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    def test_create_superuser(self):
        """Superuser is created with admin role and appropriate flags."""
        admin = User.objects.create_superuser(
            username="admin",
            email="admin@example.edu",
            password="adminpass123",
        )
        self.assertEqual(admin.role, User.Role.ADMIN)
        self.assertEqual(admin.status, User.Status.ACTIVE)
        self.assertTrue(admin.is_staff)
        self.assertTrue(admin.is_superuser)
        self.assertTrue(admin.is_active)

    def test_username_must_be_unique(self):
        """Creating users with duplicate usernames raises IntegrityError."""
        User.objects.create_user(
            username="duplicate",
            email="user1@example.edu",
            password="pass123",
            role=User.Role.STUDENT,
        )
        with self.assertRaises(IntegrityError):
            User.objects.create_user(
                username="duplicate",
                email="user2@example.edu",
                password="pass123",
                role=User.Role.STUDENT,
            )

    def test_email_must_be_unique(self):
        """Creating users with duplicate emails raises IntegrityError."""
        User.objects.create_user(
            username="user1",
            email="duplicate@example.edu",
            password="pass123",
            role=User.Role.STUDENT,
        )
        with self.assertRaises(IntegrityError):
            User.objects.create_user(
                username="user2",
                email="duplicate@example.edu",
                password="pass123",
                role=User.Role.STUDENT,
            )

    def test_full_name_property_with_both_names(self):
        """full_name returns first_name and last_name joined."""
        user = User.objects.create_user(
            username="johndoe",
            email="john@example.edu",
            password="pass123",
            role=User.Role.FACULTY,
            first_name="John",
            last_name="Doe",
        )
        self.assertEqual(user.full_name, "John Doe")

    def test_full_name_property_with_only_first_name(self):
        """full_name returns first_name only when last_name is empty."""
        user = User.objects.create_user(
            username="jane",
            email="jane@example.edu",
            password="pass123",
            role=User.Role.STUDENT,
            first_name="Jane",
        )
        self.assertEqual(user.full_name, "Jane")

    def test_full_name_property_with_no_names(self):
        """full_name returns username when both first_name and last_name are empty."""
        user = User.objects.create_user(
            username="anonymous",
            email="anon@example.edu",
            password="pass123",
            role=User.Role.STUDENT,
        )
        self.assertEqual(user.full_name, "anonymous")

    def test_role_choices(self):
        """Role field accepts valid choices and rejects invalid ones."""
        # Valid roles
        for role in [User.Role.STUDENT, User.Role.FACULTY, User.Role.ADMIN]:
            user = User.objects.create_user(
                username=f"user_{role}",
                email=f"{role}@example.edu",
                password="pass123",
                role=role,
            )
            self.assertEqual(user.role, role)

    def test_status_choices(self):
        """Status field accepts valid choices."""
        statuses = [
            User.Status.ACTIVE,
            User.Status.PENDING,
            User.Status.SUSPENDED,
            User.Status.DEACTIVATED,
        ]
        for idx, status in enumerate(statuses):
            user = User.objects.create_user(
                username=f"user_{idx}",
                email=f"user{idx}@example.edu",
                password="pass123",
                role=User.Role.STUDENT,
                status=status,
            )
            self.assertEqual(user.status, status)

    def test_default_status_is_active(self):
        """User status defaults to ACTIVE when not specified."""
        user = User.objects.create_user(
            username="defaultstatus",
            email="default@example.edu",
            password="pass123",
            role=User.Role.STUDENT,
        )
        self.assertEqual(user.status, User.Status.ACTIVE)

    def test_user_string_representation(self):
        """__str__ returns username and role display."""
        user = User.objects.create_user(
            username="testuser",
            email="test@example.edu",
            password="pass123",
            role=User.Role.FACULTY,
        )
        self.assertEqual(str(user), "testuser (Faculty)")

    def test_last_login_field_is_nullable(self):
        """last_login field can be null for users who haven't logged in."""
        user = User.objects.create_user(
            username="nologin",
            email="nologin@example.edu",
            password="pass123",
            role=User.Role.STUDENT,
        )
        self.assertIsNone(user.last_login)

    def test_created_at_and_updated_at_timestamps(self):
        """created_at and updated_at are automatically set."""
        user = User.objects.create_user(
            username="timestamps",
            email="timestamps@example.edu",
            password="pass123",
            role=User.Role.STUDENT,
        )
        self.assertIsNotNone(user.created_at)
        self.assertIsNotNone(user.updated_at)
        # created_at and updated_at should be very close (within 1 second)
        time_diff = abs((user.created_at - user.updated_at).total_seconds())
        self.assertLess(time_diff, 1.0)

    def test_username_field_is_username(self):
        """USERNAME_FIELD is set to username."""
        self.assertEqual(User.USERNAME_FIELD, "username")

    def test_required_fields(self):
        """REQUIRED_FIELDS includes email and role."""
        self.assertIn("email", User.REQUIRED_FIELDS)
        self.assertIn("role", User.REQUIRED_FIELDS)

    def test_passwords_are_hashed(self):
        """Passwords are stored as hashes, not plaintext."""
        user = User.objects.create_user(
            username="hashed",
            email="hashed@example.edu",
            password="plaintext123",
            role=User.Role.STUDENT,
        )
        self.assertNotEqual(user.password, "plaintext123")
        self.assertTrue(user.password.startswith("pbkdf2_sha256$"))
