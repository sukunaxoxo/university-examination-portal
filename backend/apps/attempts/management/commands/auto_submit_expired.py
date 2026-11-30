"""
Management command to auto-submit overdue attempts and close expired LIVE examinations.
Suitable for cron scheduling in deployments without Celery.
"""
from django.core.management.base import BaseCommand

from examinations.services import ExamLifecycleService


class Command(BaseCommand):
    help = "Auto-submit expired IN_PROGRESS attempts and close LIVE examinations past end_at."

    def handle(self, *args, **options):
        ExamLifecycleService.sync_expired_examinations()
        self.stdout.write(self.style.SUCCESS("Expired examinations and attempts synchronized."))
