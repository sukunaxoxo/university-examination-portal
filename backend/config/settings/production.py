"""
Production settings.
DEBUG=False, enforced ALLOWED_HOSTS, HTTPS-only cookies, SSL database.
"""
from .base import *  # noqa: F401, F403
import environ

env = environ.Env()

DEBUG = False

# Production ALLOWED_HOSTS MUST be provided via the environment (comma-separated list)
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS")

# ---------------------------------------------------------------------------
# Security hardening (HTTPS-only)
# ---------------------------------------------------------------------------
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

# HTTPS / HSTS
SECURE_HSTS_SECONDS = 31536000  # 1 year
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True

# Cookies require HTTPS in production
SIMPLE_JWT = {
    **SIMPLE_JWT,  # noqa: F405
    "AUTH_COOKIE_SECURE": True,
}

# ---------------------------------------------------------------------------
# Database — SSL required; must be a PostgreSQL URL with sslmode=require
# (Requirement 20.7, 1.7)
# ---------------------------------------------------------------------------
import dj_database_url  # noqa: E402

_database_url = env("DATABASE_URL")  # required; raises ImproperlyConfigured if absent
DATABASES = {
    "default": dj_database_url.parse(
        _database_url,
        conn_max_age=600,
        conn_health_checks=True,
        ssl_require=True,  # enforce SSL for Supabase / production PostgreSQL
    )
}

# ---------------------------------------------------------------------------
# Email (SMTP in production)
# ---------------------------------------------------------------------------
EMAIL_BACKEND = env("EMAIL_BACKEND", default="django.core.mail.backends.smtp.EmailBackend")
EMAIL_HOST = env("EMAIL_HOST", default="")
EMAIL_PORT = env.int("EMAIL_PORT", default=587)
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=True)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")

# ---------------------------------------------------------------------------
# HTTPS proxy header (behind Nginx / load balancer)
# ---------------------------------------------------------------------------
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
