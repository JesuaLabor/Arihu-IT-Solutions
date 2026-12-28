from django.contrib import admin

from .models import Inquiry


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    list_display = (
        "created_at",
        "kind",
        "event_date",
        "name",
        "email",
        "company",
        "service",
        "project",
        "status",
    )
    # The admin's automatic select_related() skips a nullable foreign key.
    list_select_related = ("project",)
    list_filter = ("status", "kind", "service")
    search_fields = ("name", "email", "company")
    list_editable = ("status",)
