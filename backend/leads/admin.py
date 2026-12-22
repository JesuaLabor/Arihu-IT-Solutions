from django.contrib import admin

from .models import Inquiry


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    list_display = ("created_at", "kind", "name", "email", "company", "service", "status")
    list_filter = ("status", "kind", "service")
    search_fields = ("name", "email", "company")
    list_editable = ("status",)
