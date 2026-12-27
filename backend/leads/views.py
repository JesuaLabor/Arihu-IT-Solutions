import logging
import re

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from projects.models import Project

from .models import Budget, Inquiry, Service

log = logging.getLogger(__name__)

CONSENT_MSG = "You must agree to the privacy notice."


class InquirySerializer(serializers.ModelSerializer):
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    company = serializers.CharField(max_length=150, required=False, allow_blank=True)
    service = serializers.ChoiceField(Service.choices, required=False, allow_blank=True)
    budget = serializers.ChoiceField(Budget.choices, required=False, allow_blank=True)
    message = serializers.CharField(max_length=5000)
    # Not a CharField or a SlugRelatedField: a bad or stale slug must never block a message.
    project = serializers.JSONField(required=False)

    class Meta:
        model = Inquiry
        fields = [
            "kind", "name", "email", "phone", "company", "service", "budget", "message", "consent",
            "project",
        ]  # fmt: skip

    def validate_project(self, value) -> Project | None:
        slug = value.strip() if isinstance(value, str) else ""
        # The pattern first: Postgres errors on a NUL byte in a query.
        if not re.fullmatch(r"[a-z0-9-]+", slug):
            return None
        return Project.objects.filter(published=True, slug=slug).first()

    def validate_consent(self, value: bool) -> bool:
        if value is not True:
            raise serializers.ValidationError(CONSENT_MSG)
        return value

    def validate(self, attrs: dict) -> dict:
        if attrs.get("budget") and attrs["kind"] != Inquiry.Kind.QUOTE:
            raise serializers.ValidationError(
                {"budget": ["Budget is only allowed for quote requests."]}
            )
        return attrs


def notify_staff(inquiry_id: int) -> None:
    try:
        i = Inquiry.objects.select_related("project").get(pk=inquiry_id)
        send_mail(
            f"New {i.kind} inquiry #{i.pk}",
            f"From: {i.name} <{i.email}>\nPhone: {i.phone}\nCompany: {i.company}\n"
            f"Service: {i.service}\nBudget: {i.budget}\n"
            f"Project: {i.project.title if i.project else ''}\n\n{i.message}",
            settings.DEFAULT_FROM_EMAIL,
            [settings.STAFF_EMAIL],
        )
    except Exception as e:  # the record is saved; never fail the request
        log.error("inquiry email failed: %s", type(e).__name__)


class InquiryView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "inquiries"

    def post(self, request) -> Response:
        data = request.data
        if isinstance(data, dict) and str(data.get("website") or "").strip():
            return Response({"id": 0}, status=201)
        ser = InquirySerializer(data=data)
        ser.is_valid(raise_exception=True)
        obj = ser.save()
        transaction.on_commit(lambda: notify_staff(obj.pk))
        return Response({"id": obj.pk}, status=201)
