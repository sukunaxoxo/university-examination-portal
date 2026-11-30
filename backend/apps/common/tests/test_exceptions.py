"""
Tests for custom exception handler and error envelope format.
"""
import uuid
from unittest.mock import Mock

from django.test import TestCase, RequestFactory
from rest_framework import exceptions, status

from common.exceptions import (
    AttemptClosedError,
    InUseError,
    InvalidTransitionError,
    custom_exception_handler,
)


class ErrorEnvelopeTestCase(TestCase):
    """Verify error responses follow the standard envelope format."""

    def setUp(self):
        self.factory = RequestFactory()
        self.request = self.factory.get("/test/")

    def test_validation_error_format(self):
        """VALIDATION_ERROR returns correct envelope."""
        exc = exceptions.ValidationError({"field": ["This field is required."]})
        response = custom_exception_handler(exc, {"request": self.request})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", response.data)
        error = response.data["error"]
        self.assertEqual(error["code"], "VALIDATION_ERROR")
        self.assertIn("message", error)
        self.assertIn("details", error)
        self.assertIn("request_id", error)
        # Verify request_id is a valid UUID
        uuid.UUID(error["request_id"])

    def test_not_authenticated_format(self):
        """NOT_AUTHENTICATED returns correct envelope."""
        exc = exceptions.NotAuthenticated()
        response = custom_exception_handler(exc, {"request": self.request})

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        error = response.data["error"]
        self.assertEqual(error["code"], "NOT_AUTHENTICATED")

    def test_permission_denied_format(self):
        """PERMISSION_DENIED returns correct envelope."""
        exc = exceptions.PermissionDenied()
        response = custom_exception_handler(exc, {"request": self.request})

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        error = response.data["error"]
        self.assertEqual(error["code"], "PERMISSION_DENIED")

    def test_not_found_format(self):
        """NOT_FOUND returns correct envelope."""
        exc = exceptions.NotFound()
        response = custom_exception_handler(exc, {"request": self.request})

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        error = response.data["error"]
        self.assertEqual(error["code"], "NOT_FOUND")

    def test_method_not_allowed_format(self):
        """METHOD_NOT_ALLOWED returns correct envelope."""
        exc = exceptions.MethodNotAllowed("POST")
        response = custom_exception_handler(exc, {"request": self.request})

        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        error = response.data["error"]
        self.assertEqual(error["code"], "METHOD_NOT_ALLOWED")

    def test_rate_limited_format(self):
        """RATE_LIMITED returns correct envelope."""
        exc = exceptions.Throttled(wait=60)
        response = custom_exception_handler(exc, {"request": self.request})

        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        error = response.data["error"]
        self.assertEqual(error["code"], "RATE_LIMITED")
        self.assertIn("Retry-After", response)

    def test_invalid_transition_error(self):
        """InvalidTransitionError returns correct envelope."""
        exc = InvalidTransitionError()
        response = custom_exception_handler(exc, {"request": self.request})

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        error = response.data["error"]
        self.assertEqual(error["code"], "INVALID_TRANSITION")

    def test_in_use_error(self):
        """InUseError returns correct envelope."""
        exc = InUseError()
        response = custom_exception_handler(exc, {"request": self.request})

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        error = response.data["error"]
        self.assertEqual(error["code"], "IN_USE")

    def test_attempt_closed_error(self):
        """AttemptClosedError returns correct envelope."""
        exc = AttemptClosedError()
        response = custom_exception_handler(exc, {"request": self.request})

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        error = response.data["error"]
        self.assertEqual(error["code"], "ATTEMPT_CLOSED")

    def test_server_error_format(self):
        """Unexpected exceptions return SERVER_ERROR envelope."""
        exc = Exception("Something went wrong")
        response = custom_exception_handler(exc, {"request": self.request})

        self.assertEqual(response.status_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
        error = response.data["error"]
        self.assertEqual(error["code"], "SERVER_ERROR")
        self.assertIn("request_id", error)
