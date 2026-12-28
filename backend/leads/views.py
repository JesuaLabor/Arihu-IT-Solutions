import logging
import re
from datetime import date

from django.conf import settings
from django.core.mail import EmailMessage
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from projects.models import Project

from .models import Budget, Inquiry, Package, Service

log = logging.getLogger(__name__)

CONSENT_MSG = "You must agree to the privacy notice."
EVENT_FIELDS = ["package", "event_date", "venue", "contestants", "judges", "rounds"]


def send_email(subject: str, body: str, to: str, reply_to: str) -> bool:
    """False when it was not sent. The record is saved by then, so this never fails the request."""
    try:
        EmailMessage(subject, body, settings.DEFAULT_FROM_EMAIL, [to], reply_to=[reply_to]).send()
    except Exception as e:
        log.error("email failed (%s): %s", subject, type(e).__name__)
        return False
    return True


class InquirySerializer(serializers.ModelSerializer):
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    company = serializers.CharField(max_length=150, required=False, allow_blank=True)
    service = serializers.ChoiceField(Service.choices, required=False, allow_blank=True)
    budget = serializers.ChoiceField(Budget.choices, required=False, allow_blank=True)
    package = serializers.ChoiceField(Package.choices, required=False, allow_blank=True)
    event_date = serializers.DateField(required=False)
    venue = serializers.CharField(max_length=200, required=False, allow_blank=True)
    contestants = serializers.CharField(max_length=30, required=False, allow_blank=True)
    judges = serializers.CharField(max_length=30, required=False, allow_blank=True)
    rounds = serializers.CharField(max_length=30, required=False, allow_blank=True)
    message = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    # Not a CharField or a SlugRelatedField: a bad or stale slug must never block a message.
    project = serializers.JSONField(required=False)

    class Meta:
        model = Inquiry
        fields = [
            "kind", "name", "email", "phone", "company", "service", "budget", *EVENT_FIELDS,
            "message", "consent", "project",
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

    def validate_event_date(self, value: date) -> date:
        if value < timezone.localdate():
            raise serializers.ValidationError("Please choose a date that has not passed.")
        return value

    def validate(self, attrs: dict) -> dict:
        is_quote = attrs["kind"] == Inquiry.Kind.QUOTE
        errors = {}
        if attrs.get("budget") and not is_quote:
            errors["budget"] = ["Budget is only allowed for quote requests."]
        # An event is quoted from its details, anything else from the message.
        if is_quote and attrs.get("service") == Service.TABULATION:
            if not attrs.get("event_date"):
                errors["event_date"] = ["Please choose the event date."]
        else:
            for field in EVENT_FIELDS:
                if attrs.get(field):
                    errors[field] = ["Event details are only allowed for tabulation quotes."]
            if not attrs.get("message"):
                errors["message"] = ["Please enter a message."]
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


def notify_staff(i: Inquiry) -> None:
    event = ""
    if i.event_date:
        event = (
            f"Package: {i.get_package_display()}\nEvent date: {i.event_date:%A, %d %B %Y}\n"
            f"Venue: {i.venue}\nContestants: {i.contestants}\nJudges: {i.judges}\n"
            f"Rounds: {i.rounds}\n"
        )
    send_email(
        f"New {i.kind} inquiry #{i.pk}",
        f"From: {i.name} <{i.email}>\nPhone: {i.phone}\nCompany: {i.company}\n"
        f"Service: {i.service}\nBudget: {i.budget}\n{event}"
        f"Project: {i.project.title if i.project else ''}\n\n{i.message}",
        settings.STAFF_EMAIL,
        reply_to=i.email,
    )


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
        transaction.on_commit(lambda: notify_staff(obj))
        return Response({"id": obj.pk}, status=201)
