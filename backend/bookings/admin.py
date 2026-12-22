from zoneinfo import ZoneInfo

from django.conf import settings
from django.contrib import admin

from .models import AvailabilityRule, Booking


@admin.register(AvailabilityRule)
class AvailabilityRuleAdmin(admin.ModelAdmin):
    list_display = ("weekday", "start_time", "end_time")


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ("start_manila", "name", "email", "topic", "status")
    list_filter = ("status", "topic")
    search_fields = ("name", "email", "company")

    @admin.display(description="Start (Asia/Manila)", ordering="start")
    def start_manila(self, obj: Booking) -> str:
        return obj.start.astimezone(ZoneInfo(settings.TIME_ZONE)).strftime("%Y-%m-%d %H:%M")
