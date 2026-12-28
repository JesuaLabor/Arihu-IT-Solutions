from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from django.conf import settings

from .models import AvailabilityRule, Booking, ClosedDay

SLOT_MINUTES = 30
WINDOW_DAYS = 14
NOTICE_HOURS = 24
FMT = "%Y-%m-%dT%H:%M:%SZ"


def fmt(dt: datetime) -> str:
    return dt.astimezone(UTC).strftime(FMT)


def candidate_slots(now: datetime) -> list[datetime]:
    tz = ZoneInfo(settings.TIME_ZONE)
    first = now + timedelta(hours=NOTICE_HOURS)
    end = now + timedelta(days=WINDOW_DAYS)
    rules = list(AvailabilityRule.objects.all())
    closed = set(ClosedDay.objects.values_list("date", flat=True))
    step = timedelta(minutes=SLOT_MINUTES)
    out: set[datetime] = set()
    day = now.astimezone(tz).date() - timedelta(days=1)
    for _ in range(WINDOW_DAYS + 3):
        for r in (r for r in rules if r.weekday == day.weekday() and day not in closed):
            slot = datetime.combine(day, r.start_time, tzinfo=tz)
            limit = datetime.combine(day, r.end_time, tzinfo=tz)
            while slot + step <= limit:
                u = slot.astimezone(UTC)
                if first <= u < end:
                    out.add(u)
                slot += step
        day += timedelta(days=1)
    return sorted(out)


def available_slots(now: datetime) -> list[datetime]:
    cands = candidate_slots(now)
    if not cands:
        return []
    taken = set(
        Booking.objects.filter(status=Booking.Status.CONFIRMED, start__in=cands).values_list(
            "start", flat=True
        )
    )
    return [s for s in cands if s not in taken]
