"""
Local development settings.
DEBUG=True, console email backend, lax cookie security.
"""
from .base import *  # noqa: F401, F403

DEBUG = True

# Allow all hosts in local dev (overridden by ALLOWED_HOSTS env var if set)
ALLOWED_HOSTS = ["*"]

# Use console email so password-reset tokens appear in the terminal
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"

# Cookies do NOT require HTTPS in local development
SIMPLE_JWT = {
    **SIMPLE_JWT,  # noqa: F405
    "AUTH_COOKIE_SECURE": False,
}

# Disable SSL redirect locally
SECURE_SSL_REDIRECT = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False

# Vite dev server can run on :5173 or :8080 depending on what's free
CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
]
CSRF_TRUSTED_ORIGINS = CORS_ALLOWED_ORIGINS
