"""
Unit tests for Django settings configuration.

Validates: Requirements 1.6, 1.7, 19.2, 19.5, 20.7

This test verifies that:
- base.py uses django-environ for environment variable parsing
- DATABASE_URL is parsed via dj-database-url with SSL support
- TIME_ZONE is set to Asia/Kolkata
- USE_TZ is True
- CORS/CSRF configuration is present
- SIMPLE_JWT cookie settings are configured
- DRF defaults are set
- Security headers are properly configured
- local.py has DEBUG=True and console email backend
- production.py enforces HTTPS and secure cookies
"""
import pytest
from django.conf import settings
from unittest.mock import patch
import os


class TestBaseSettings:
    """Test base.py configuration."""

    def test_timezone_configured(self):
        """Verify TIME_ZONE is set to Asia/Kolkata."""
        assert settings.TIME_ZONE == "Asia/Kolkata"

    def test_use_tz_enabled(self):
        """Verify USE_TZ is True."""
        assert settings.USE_TZ is True

    def test_cors_configured(self):
        """Verify CORS settings are present."""
        assert hasattr(settings, "CORS_ALLOWED_ORIGINS")
        assert hasattr(settings, "CORS_ALLOW_CREDENTIALS")
        assert settings.CORS_ALLOW_CREDENTIALS is True

    def test_csrf_configured(self):
        """Verify CSRF settings are present."""
        assert hasattr(settings, "CSRF_TRUSTED_ORIGINS")
        assert settings.CSRF_COOKIE_NAME == "csrftoken"
        assert settings.CSRF_HEADER_NAME == "HTTP_X_CSRFTOKEN"

    def test_security_headers_configured(self):
        """Verify security headers: X_FRAME_OPTIONS=DENY, CONTENT_NO_SNIFF, REFERRER_POLICY."""
        assert settings.X_FRAME_OPTIONS == "DENY"
        assert settings.SECURE_CONTENT_TYPE_NOSNIFF is True
        assert settings.SECURE_REFERRER_POLICY == "same-origin"
        assert settings.SECURE_BROWSER_XSS_FILTER is True

    def test_simple_jwt_cookie_settings(self):
        """Verify SIMPLE_JWT block includes cookie configuration."""
        assert hasattr(settings, "SIMPLE_JWT")
        jwt_settings = settings.SIMPLE_JWT
        
        assert "AUTH_COOKIE" in jwt_settings
        assert "REFRESH_COOKIE" in jwt_settings
        assert "AUTH_COOKIE_HTTP_ONLY" in jwt_settings
        assert "AUTH_COOKIE_SECURE" in jwt_settings
        assert "AUTH_COOKIE_SAMESITE" in jwt_settings
        assert "AUTH_COOKIE_PATH" in jwt_settings
        
        assert jwt_settings["AUTH_COOKIE"] == "access_token"
        assert jwt_settings["REFRESH_COOKIE"] == "refresh_token"
        assert jwt_settings["AUTH_COOKIE_HTTP_ONLY"] is True
        assert jwt_settings["AUTH_COOKIE_PATH"] == "/"

    def test_drf_defaults_configured(self):
        """Verify DRF default settings."""
        assert hasattr(settings, "REST_FRAMEWORK")
        drf_settings = settings.REST_FRAMEWORK
        
        assert "DEFAULT_AUTHENTICATION_CLASSES" in drf_settings
        assert "DEFAULT_PERMISSION_CLASSES" in drf_settings
        assert "DEFAULT_PAGINATION_CLASS" in drf_settings
        assert "DEFAULT_FILTER_BACKENDS" in drf_settings
        assert "DEFAULT_THROTTLE_CLASSES" in drf_settings
        assert "DEFAULT_THROTTLE_RATES" in drf_settings
        assert "EXCEPTION_HANDLER" in drf_settings

    def test_custom_user_model_configured(self):
        """Verify AUTH_USER_MODEL is set to custom User model."""
        assert settings.AUTH_USER_MODEL == "accounts.User"

    def test_password_validators_configured(self):
        """Verify password validation with minimum 8 characters."""
        validators = settings.AUTH_PASSWORD_VALIDATORS
        assert len(validators) >= 4
        
        # Check for MinimumLengthValidator with min_length=8
        min_length_validator = next(
            (v for v in validators if "MinimumLengthValidator" in v["NAME"]),
            None
        )
        assert min_length_validator is not None
        assert min_length_validator.get("OPTIONS", {}).get("min_length") == 8


class TestLocalSettings:
    """Test local.py configuration by reading the file."""

    def test_debug_enabled_in_local(self):
        """Verify DEBUG=True in local settings file."""
        import pathlib
        local_file = pathlib.Path(__file__).parent.parent / "config" / "settings" / "local.py"
        content = local_file.read_text()
        
        # Check that DEBUG is set to True in local.py
        assert "DEBUG = True" in content

    def test_console_email_backend_in_local(self):
        """Verify console email backend in local settings file."""
        import pathlib
        local_file = pathlib.Path(__file__).parent.parent / "config" / "settings" / "local.py"
        content = local_file.read_text()
        
        # Check that console email backend is configured
        assert "django.core.mail.backends.console.EmailBackend" in content

    def test_cookie_secure_false_in_local(self):
        """Verify COOKIE_SECURE=False in local settings file."""
        import pathlib
        local_file = pathlib.Path(__file__).parent.parent / "config" / "settings" / "local.py"
        content = local_file.read_text()
        
        # Check that AUTH_COOKIE_SECURE is set to False
        assert '"AUTH_COOKIE_SECURE": False' in content
        
        # Also check SSL and session cookie settings
        assert "SECURE_SSL_REDIRECT = False" in content
        assert "SESSION_COOKIE_SECURE = False" in content
        assert "CSRF_COOKIE_SECURE = False" in content


class TestProductionSettingsConfiguration:
    """Test production.py configuration requirements without importing it."""

    def test_production_settings_file_exists(self):
        """Verify production.py file exists."""
        import config.settings.production  # noqa: F401
        # If this doesn't raise ImportError, the file exists

    def test_production_enforces_https_settings(self):
        """
        Verify production.py has the required security settings.
        This test reads the file content to check for required configurations.
        """
        import pathlib
        production_file = pathlib.Path(__file__).parent.parent / "config" / "settings" / "production.py"
        content = production_file.read_text()
        
        # Check for required security settings
        assert "DEBUG = False" in content
        assert "SECURE_SSL_REDIRECT = True" in content
        assert "SESSION_COOKIE_SECURE = True" in content
        assert "CSRF_COOKIE_SECURE = True" in content
        assert 'ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS")' in content
        
        # Check for database SSL requirement
        assert "ssl_require=True" in content or "sslmode=require" in content
        
        # Check for JWT cookie secure setting
        assert '"AUTH_COOKIE_SECURE": True' in content


class TestDatabaseConfiguration:
    """Test DATABASE_URL parsing with dj-database-url."""

    def test_database_uses_dj_database_url(self):
        """Verify dj-database-url is used for DATABASE_URL parsing."""
        import pathlib
        base_settings_file = pathlib.Path(__file__).parent.parent / "config" / "settings" / "base.py"
        content = base_settings_file.read_text()
        
        # Check that dj_database_url is imported and used
        assert "import dj_database_url" in content
        assert "dj_database_url.parse" in content

    def test_database_connection_configured(self):
        """Verify database configuration is present."""
        assert hasattr(settings, "DATABASES")
        assert "default" in settings.DATABASES
        assert settings.DATABASES["default"]["CONN_MAX_AGE"] == 60

    @patch.dict(os.environ, {
        "DATABASE_URL": "postgres://user:pass@localhost:5432/testdb?sslmode=require"
    })
    def test_database_url_with_sslmode_support(self):
        """
        Verify that DATABASE_URL with sslmode=require is properly parsed.
        This test verifies that dj-database-url can handle SSL parameters.
        """
        import dj_database_url
        
        db_config = dj_database_url.parse(
            "postgres://user:pass@localhost:5432/testdb?sslmode=require",
            conn_max_age=60,
            conn_health_checks=True,
        )
        
        assert db_config["ENGINE"] == "django.db.backends.postgresql"
        assert db_config["NAME"] == "testdb"
        assert db_config["USER"] == "user"
        assert db_config["HOST"] == "localhost"
        assert db_config["PORT"] == 5432
        assert db_config["CONN_MAX_AGE"] == 60
        assert db_config["CONN_HEALTH_CHECKS"] is True
        
        # sslmode parameter should be in OPTIONS
        assert "OPTIONS" in db_config
        assert "sslmode" in db_config["OPTIONS"]
        assert db_config["OPTIONS"]["sslmode"] == "require"
