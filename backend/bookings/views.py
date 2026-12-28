from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from leads.views import CONSENT_MSG, send_email

from .models import Booking, Topic
from .slots import available_slots, candidate_slots, fmt

TAKEN_MSG = "This slot was just booked. Please pick another time."
BAD_START_MSG = "This time is not available. Please pick another slot."
# The booking page says the same (meetingOptions in content.ts).
MEETING_TEXT = {
    Booking.Meeting.PHONE: "We will call you on the phone number you gave us.",
    Booking.Meeting.VIDEO: "We will email you the link for the video call before it starts.",
}


class BookingSerializer(serializers.ModelSerializer):
    start = serializers.CharField()
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    company = serializers.CharField(max_length=150, required=False, allow_blank=True)
    meeting = serializers.ChoiceField(Booking.Meeting.choices)
    topic = serializers.ChoiceField(Topic.choices)
    notes = serializers.CharField(max_length=2000, required=False, allow_blank=True)

    class Meta:
        model = Booking
        fields = [
            "start", "name", "email", "meeting", "phone", "company", "topic", "notes", "consent",
        ]  # fmt: skip

    def validate_consent(self, value: bool) -> bool:
        if value is not True:
            raise serializers.ValidationError(CONSENT_MSG)
        return value

    def validate(self, attrs: dict) -> dict:
        if attrs["meeting"] == Booking.Meeting.PHONE and not attrs.get("phone"):
            raise serializers.ValidationError(
                {"phone": ["Please enter a phone number, so we can call you."]}
            )
        return attrs


class SlotsView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request) -> Response:
        return Response([{"start": fmt(s)} for s in available_slots(timezone.now())])


def notify_booking(b: Booking) -> bool:
    """Tells staff and the visitor. False when the visitor's confirmation was not sent."""
    when = b.start.astimezone(ZoneInfo(settings.TIME_ZONE)).strftime("%A, %d %B %Y at %I:%M %p")
    when = f"{when} (Asia/Manila, UTC+8)"
    send_email(
        f"New booking #{b.pk}",
        f"{when}\nMeeting: {b.get_meeting_display()}\nTopic: {b.topic}\n"
        f"From: {b.name} <{b.email}>\nPhone: {b.phone}\nCompany: {b.company}\n\n{b.notes}",
        settings.STAFF_EMAIL,
        reply_to=b.email,
    )
    # No visitor-supplied text here: it would let anyone relay arbitrary copy to any address.
    return send_email(
        "Your Arihu IT Solutions consultation",
        f"Your consultation with Arihu IT Solutions is confirmed for {when}.\n\n"
        f"{MEETING_TEXT[b.meeting]}\n\nTo change the time or cancel, reply to this email.",
        b.email,
        reply_to=settings.STAFF_EMAIL,
    )


class BookingView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "bookings"

    def post(self, request) -> Response:
        data = request.data
        if isinstance(data, dict) and str(data.get("website") or "").strip():
            return Response({"id": 0, "start": data.get("start"), "emailed": True}, status=201)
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
        # After the commit, and not in on_commit: the page needs to know if the email went out.
        emailed = notify_booking(booking)
        return Response({"id": booking.pk, "start": fmt(start), "emailed": emailed}, status=201)
