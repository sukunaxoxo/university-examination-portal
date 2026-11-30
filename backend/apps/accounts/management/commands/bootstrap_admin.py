"""
Interactive management command to create the initial Admin user securely.
No password is read from environment variables or CLI flags.
"""
import getpass

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

User = get_user_model()


class Command(BaseCommand):
    help = "Interactively create an initial Admin account without passing secrets on CLI or env."

    def handle(self, *args, **options):
        username = input("Admin username: ").strip()
        if not username:
            raise CommandError("Username is required.")
        if User.objects.filter(username__iexact=username).exists():
            raise CommandError(f"User '{username}' already exists.")

        email = input("Admin email: ").strip()
        if not email:
            raise CommandError("Email is required.")
        if User.objects.filter(email__iexact=email).exists():
            raise CommandError(f"Email '{email}' is already registered.")

        first_name = input("First name [Portal]: ").strip() or "Portal"
        last_name = input("Last name [Administrator]: ").strip() or "Administrator"

        while True:
            password = getpass.getpass("Password: ")
            confirm = getpass.getpass("Confirm password: ")
            if password != confirm:
                self.stderr.write("Passwords do not match. Try again.")
                continue
            try:
                validate_password(password)
            except ValidationError as exc:
                for msg in exc.messages:
                    self.stderr.write(f"Password error: {msg}")
                continue
            break

        admin = User.objects.create_superuser(
            username=username,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
        )
        self.stdout.write(self.style.SUCCESS(f"Created Admin account: {admin.username} ({admin.email})"))
