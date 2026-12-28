from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q

from leads.models import Service


class Topic(models.TextChoices):
    MANAGED_IT = Service.MANAGED_IT.value, Service.MANAGED_IT.label
    CLOUD = Service.CLOUD.value, Service.CLOUD.label
    SOFTWARE = Service.SOFTWARE.value, Service.SOFTWARE.label
    CYBERSECURITY = Service.CYBERSECURITY.value, Service.CYBERSECURITY.label
    TABULATION = Service.TABULATION.value, Service.TABULATION.label
    OTHER = Service.OTHER.value, Service.OTHER.label
    TABULATION_DEMO = "tabulation_demo", "Tabulation Solutions demo"


class AvailabilityRule(models.Model):
    class Weekday(models.IntegerChoices):
        MONDAY = 0, "Monday"
        TUESDAY = 1, "Tuesday"
        WEDNESDAY = 2, "Wednesday"
        THURSDAY = 3, "Thursday"
        FRIDAY = 4, "Friday"
        SATURDAY = 5, "Saturday"
        SUNDAY = 6, "Sunday"

    weekday = models.PositiveSmallIntegerField(choices=Weekday)
    start_time = models.TimeField(help_text="Manila wall-clock time")
    end_time = models.TimeField(help_text="Manila wall-clock time")

    class Meta:
        ordering = ["weekday", "start_time"]
        constraints = [
            models.CheckConstraint(
                condition=Q(end_time__gt=F("start_time")), name="availabilityrule_end_after_start"
            ),
            models.CheckConstraint(
                condition=Q(weekday__lte=6), name="availabilityrule_weekday_range"
            ),
            models.UniqueConstraint(
                fields=["weekday", "start_time", "end_time"], name="availabilityrule_unique"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.get_weekday_display()} {self.start_time:%H:%M}-{self.end_time:%H:%M}"


class ClosedDay(models.Model):
    date = models.DateField(
        unique=True,
        help_text="No consultation can be booked on this day. "
        "Consultations already booked on it stay booked.",
    )
    reason = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="For you only; visitors do not see it. Example: Christmas Day.",
    )

    class Meta:
        ordering = ["date"]

    def __str__(self) -> str:
        return f"{self.date:%Y-%m-%d} {self.reason}".strip()


class Booking(models.Model):
    class Meeting(models.TextChoices):
        PHONE = "phone", "Phone call"
        VIDEO = "video", "Video call"

    class Status(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmed"
        CANCELLED = "cancelled", "Cancelled"

    start = models.DateTimeField()
    name = models.CharField(max_length=100)
    email = models.EmailField(max_length=254)
    phone = models.CharField(max_length=30, blank=True, default="")
    company = models.CharField(max_length=150, blank=True, default="")
    # Blank only on bookings made before the choice existed.
    meeting = models.CharField(max_length=20, choices=Meeting, blank=True, default="")
    topic = models.CharField(max_length=20, choices=Topic)
    notes = models.TextField(blank=True, default="")
    consent = models.BooleanField()
    status = models.CharField(max_length=20, choices=Status, default=Status.CONFIRMED)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["start"]
        constraints = [
            models.UniqueConstraint(
                fields=["start"],
                condition=Q(status="confirmed"),
                name="uniq_confirmed_booking_start",
            )
        ]
        indexes = [models.Index(fields=["start"], name="booking_start_idx")]

    def __str__(self) -> str:
        return f"Booking #{self.pk} {self.start:%Y-%m-%d %H:%M}"

    def clean(self) -> None:
        if (
            self.status == self.Status.CONFIRMED
            and Booking.objects.filter(start=self.start, status=self.Status.CONFIRMED)
            .exclude(pk=self.pk)
            .exists()
        ):
            raise ValidationError("Another confirmed booking already uses this slot.")
