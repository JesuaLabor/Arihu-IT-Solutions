from datetime import time

from django.core.management.base import BaseCommand

from bookings.models import AvailabilityRule


class Command(BaseCommand):
    help = "Create default availability (Mon-Fri 09:00-17:00) when no rule exists."

    def handle(self, *args, **options):
        if AvailabilityRule.objects.exists():
            self.stdout.write("Availability rules exist; nothing to seed.")
            return
        for weekday in range(5):
            AvailabilityRule.objects.get_or_create(
                weekday=weekday, start_time=time(9), end_time=time(17)
            )
        self.stdout.write("Seeded Mon-Fri 09:00-17:00.")
