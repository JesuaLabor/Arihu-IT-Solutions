import logging
from zoneinfo import ZoneInfo

from django.conf import settings
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from leads.views import CONSENT_MSG

from .models import Booking, Topic
from .slots import available_slots, candidate_slots, fmt

log = logging.getLogger(__name__)

TAKEN_MSG = "This slot was just booked. Please pick another time."
BAD_START_MSG = "This time is not available. Please pick another slot."


class BookingSerializer(serializers.ModelSerializer):
    start = serializers.CharField()
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    company = serializers.CharField(max_length=150, required=False, allow_blank=True)
    topic = serializers.ChoiceField(Topic.choices)
    notes = serializers.CharField(max_length=2000, required=False, allow_blank=True)

    class Meta:
        model = Booking
        fields = ["start", "name", "email", "phone", "company", "topic", "notes", "consent"]

    def validate_consent(self, value: bool) -> bool:
        if value is not True:
            raise serializers.ValidationError(CONSENT_MSG)
        return value


class SlotsView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request) -> Response:
        return Response([{"start": fmt(s)} for s in available_slots(timezone.now())])


def _send(subject: str, body: str, to: str) -> None:
    try:
        send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [to])
    except Exception as e:  # the record is saved; never fail the request
        log.error("booking email failed: %s", type(e).__name__)


def notify_booking(booking_id: int) -> None:
    try:
        b = Booking.objects.get(pk=booking_id)
    except Booking.DoesNotExist:
        return
    when = b.start.astimezone(ZoneInfo(settings.TIME_ZONE)).strftime("%A, %d %B %Y at %I:%M %p")
    when = f"{when} (Asia/Manila, UTC+8)"
    _send(
        f"New booking #{b.pk}",
        f"{when}\nTopic: {b.topic}\nFrom: {b.name} <{b.email}>\nPhone: {b.phone}\n"
        f"Company: {b.company}\n\n{b.notes}",
        settings.STAFF_EMAIL,
    )
    # No visitor-supplied text here: it would let anyone relay arbitrary copy to any address.
    _send(
        "Your Arihu IT Solutions consultation",
        f"Your consultation with Arihu IT Solutions is confirmed for {when}.",
        b.email,
    )


class BookingView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "bookings"

    def post(self, request) -> Response:
        data = request.data
        if isinstance(data, dict) and str(data.get("website") or "").strip():
            return Response({"id": 0, "start": data.get("start")}, status=201)
        ser = BookingSerializer(data=data)
        ser.is_valid(raise_exception=True)
        cands = {fmt(s): s for s in candidate_slots(timezone.now())}
        start = cands.get(ser.validated_data["start"])
        if start is None:
            return Response({"start": [BAD_START_MSG]}, status=400)
        if Booking.objects.filter(start=start, status=Booking.Status.CONFIRMED).exists():
            return Response({"detail": TAKEN_MSG}, status=409)
        try:
            with transaction.atomic():
                booking = Booking.objects.create(**{**ser.validated_data, "start": start})
        except IntegrityError:
            return Response({"detail": TAKEN_MSG}, status=409)
        transaction.on_commit(lambda: notify_booking(booking.pk))
        return Response({"id": booking.pk, "start": fmt(start)}, status=201)
