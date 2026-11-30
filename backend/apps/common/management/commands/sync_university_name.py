"""
Sync the authoritative university name from university.config.json into InstitutionSettings.
"""
from django.conf import settings
from django.core.management.base import BaseCommand

from common.models import InstitutionSettings


class Command(BaseCommand):
    help = "Sync UNIVERSITY_NAME from university.config.json into InstitutionSettings."

    def handle(self, *args, **options):
        name = getattr(settings, "UNIVERSITY_NAME", "").strip()
        if not name:
            self.stdout.write(self.style.WARNING("No UNIVERSITY_NAME configured; skipping."))
            return
        cfg = InstitutionSettings.get_solo()
        if cfg.institution_name != name:
            cfg.institution_name = name
            cfg.save(update_fields=["institution_name", "updated_at"])
            self.stdout.write(self.style.SUCCESS(f"Updated InstitutionSettings.institution_name to: {name}"))
        else:
            self.stdout.write(f"InstitutionSettings.institution_name already set to: {name}")
