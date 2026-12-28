from datetime import UTC, datetime, time, timedelta
from unittest.mock import MagicMock, patch

import pytest
from django.core import mail
from rest_framework.test import APIClient

from bookings.models import AvailabilityRule, Booking, ClosedDay
from bookings.slots import available_slots, candidate_slots, fmt

# Sunday 2026-12-27 00:00 Manila: with a day's notice, everything from Monday on is free.
NOW = datetime(2026, 12, 26, 16, 0, tzinfo=UTC)
BODY = {
    "name": "Ana", "email": "ana@example.ph", "meeting": "video", "topic": "cloud",
    "consent": True, "website": "",
}  # fmt: skip


@pytest.fixture(autouse=True)
def rules(db):
    ClosedDay.objects.all().delete()  # the official holidays, added by a migration
    for d in range(5):
        AvailabilityRule.objects.create(weekday=d, start_time=time(9), end_time=time(17))


@pytest.fixture
def client() -> APIClient:
    return APIClient()


@pytest.fixture
def frozen(monkeypatch):
    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)


def slot(day_offset: int = 0, hour_utc: int = 1) -> datetime:
    return datetime(2026, 12, 28, hour_utc, tzinfo=UTC) + timedelta(days=day_offset)


def test_16_per_weekday_and_bounds():
    one_day = [s for s in candidate_slots(NOW) if s.date() == slot().date()]
    assert len(one_day) == 16
    assert fmt(one_day[0]) == "2026-12-28T01:00:00Z"
    assert fmt(one_day[-1]) == "2026-12-28T08:30:00Z"


def test_no_weekend_and_window_edge():
    s = candidate_slots(NOW)
    assert all((x.astimezone(UTC) + timedelta(hours=8)).weekday() < 5 for x in s)
    assert max(s) < NOW + timedelta(days=14)
    assert len(s) == 10 * 16


def test_first_slot_needs_a_days_notice():
    assert min(candidate_slots(slot())) == slot(1)
    assert min(candidate_slots(slot() + timedelta(minutes=1))) == slot(1) + timedelta(minutes=30)


def test_no_slots_on_a_closed_day():
    ClosedDay.objects.create(date=slot(1).date())
    s = candidate_slots(NOW)
    assert len(s) == 9 * 16
    assert not [x for x in s if x.date() == slot(1).date()]


@pytest.mark.parametrize("why", ["too soon", "closed"])
def test_too_soon_or_closed_cannot_be_booked(client, monkeypatch, why):
    now = NOW
    if why == "closed":
        ClosedDay.objects.create(date=slot().date())
    else:
        now = slot() - timedelta(hours=23, minutes=59)
    monkeypatch.setattr("django.utils.timezone.now", lambda: now)
    r = client.post("/api/bookings/", {**BODY, "start": fmt(slot())}, format="json")
    assert r.status_code == 400 and "start" in r.json()
    assert Booking.objects.count() == 0


def test_overlapping_rules_deduplicated():
    AvailabilityRule.objects.create(weekday=0, start_time=time(9), end_time=time(12))
    assert len(candidate_slots(NOW)) == len(set(candidate_slots(NOW))) == 160


def test_booked_excluded_cancelled_not(db):
    Booking.objects.create(start=slot(), consent=True, topic="cloud", name="a", email="a@b.ph")
    Booking.objects.create(
        start=slot(hour_utc=2), consent=True, topic="cloud", name="a", email="a@b.ph",
        status="cancelled",
    )  # fmt: skip
    a = available_slots(NOW)
    assert slot() not in a and slot(hour_utc=2) in a


def test_slots_endpoint(client, frozen):
    r = client.get("/api/slots/")
    assert r.status_code == 200 and len(r.json()) == 160
    assert r.json()[0] == {"start": "2026-12-28T01:00:00Z"}


@pytest.mark.parametrize(
    ("meeting", "label", "text"),
    [
        ("phone", "Phone call", "We will call you on the phone number you gave us."),
        ("video", "Video call", "We will email you the link for the video call"),
    ],
)
def test_booking_created_with_emails(client, frozen, meeting, label, text):
    body = {**BODY, "start": fmt(slot()), "meeting": meeting, "phone": "0917 000 0000"}
    r = client.post("/api/bookings/", body, format="json")
    assert r.status_code == 201
    b = Booking.objects.get()
    assert r.json() == {"id": b.pk, "start": "2026-12-28T01:00:00Z", "emailed": True}
    assert b.meeting == meeting
    staff, visitor = mail.outbox
    assert (staff.to, staff.reply_to) == (["staff@arihu.example"], ["ana@example.ph"])
    assert (visitor.to, visitor.reply_to) == (["ana@example.ph"], ["staff@arihu.example"])
    assert "Ana" in staff.body and f"Meeting: {label}\n" in staff.body
    assert "09:00 AM" in visitor.body and "Asia/Manila" in visitor.body
    assert text in visitor.body and "To change the time or cancel, reply" in visitor.body
    # Nothing the visitor typed: anyone can book with someone else's address.
    assert "Ana" not in visitor.body and "0917" not in visitor.body


def test_a_phone_call_needs_a_number(client, frozen):
    body = {**BODY, "start": fmt(slot()), "meeting": "phone"}
    for phone in ({}, {"phone": "  "}):
        r = client.post("/api/bookings/", {**body, **phone}, format="json")
        assert r.status_code == 400
        assert r.json() == {"phone": ["Please enter a phone number, so we can call you."]}


@pytest.mark.parametrize(
    "start",
    [
        "garbage", "2026-12-28T01:15:00Z", "2026-12-28T12:00:00Z", "2026-12-27T01:00:00Z",
        "2027-02-01T01:00:00Z", "2026-12-25T01:00:00Z", "2026-12-28T01:00:00+00:00",
        "2026-12-28T1:0:0Z",
    ],
)  # fmt: skip
def test_bad_start_400(client, frozen, start):
    r = client.post("/api/bookings/", {**BODY, "start": start}, format="json")
    assert r.status_code == 400
    assert r.json() == {"start": ["This time is not available. Please pick another slot."]}


@pytest.mark.parametrize(
    "patch",
    [
        {"consent": False}, {"topic": "x"}, {"name": ""}, {"email": "x"}, {"notes": "n" * 2001},
        {"meeting": ""}, {"meeting": "x"},
    ],
)  # fmt: skip
def test_field_validation_400(client, frozen, patch):
    r = client.post("/api/bookings/", {**BODY, "start": fmt(slot()), **patch}, format="json")
    assert r.status_code == 400 and "start" not in r.json()


def test_sequential_repost_409(client, frozen):
    p = {**BODY, "start": fmt(slot())}
    assert client.post("/api/bookings/", p, format="json").status_code == 201
    r = client.post("/api/bookings/", p, format="json")
    assert r.status_code == 409
    assert r.json() == {"detail": "This slot was just booked. Please pick another time."}
    assert Booking.objects.count() == 1


def test_integrity_error_race_409(client, frozen):
    Booking.objects.create(start=slot(), consent=True, topic="cloud", name="a", email="a@b.ph")
    # Hide the existing row from the pre-check so only the DB constraint can stop the insert.
    with patch.object(Booking.objects, "filter", return_value=MagicMock(exists=lambda: False)):
        r = client.post("/api/bookings/", {**BODY, "start": fmt(slot())}, format="json")
    assert r.status_code == 409 and Booking.objects.count() == 1


def test_cancelled_slot_can_be_rebooked(client, frozen):
    Booking.objects.create(
        start=slot(), consent=True, topic="cloud", name="a", email="a@b.ph", status="cancelled"
    )
    r = client.post("/api/bookings/", {**BODY, "start": fmt(slot())}, format="json")
    assert r.status_code == 201


def test_honeypot(client, frozen):
    r = client.post("/api/bookings/", {"start": "x", "website": "bot"}, format="json")
    assert r.status_code == 201 and r.json() == {"id": 0, "start": "x", "emailed": True}
    assert Booking.objects.count() == 0 and mail.outbox == []


def test_415_and_throttle(client, frozen):
    r = client.post("/api/bookings/", "a=b", content_type="application/x-www-form-urlencoded")
    assert r.status_code == 415
    for _ in range(4):
        client.post("/api/bookings/", {}, format="json")
    assert client.post("/api/bookings/", {}, format="json").status_code == 429


@pytest.mark.parametrize(
    ("fails", "emailed", "reached"),
    [
        ("ana@example.ph", False, ["staff@arihu.example"]),
        ("staff@arihu.example", True, ["ana@example.ph"]),
    ],
)
def test_email_failure_still_201_and_is_told(
    client, frozen, monkeypatch, caplog, fails, emailed, reached
):
    real = mail.EmailMessage.send

    def flaky(self, *a, **kw):
        if self.to == [fails]:
            raise OSError(f"smtp down for {fails}")
        return real(self, *a, **kw)

    monkeypatch.setattr(mail.EmailMessage, "send", flaky)
    r = client.post("/api/bookings/", {**BODY, "start": fmt(slot())}, format="json")
    assert r.status_code == 201 and r.json()["emailed"] is emailed
    assert [m.to for m in mail.outbox] == [reached]
    assert "OSError" in caplog.text and "@" not in caplog.text  # no address in the log


def test_window_end_exclusive():
    now = slot()  # Mon 09:00 Manila
    end = now + timedelta(days=14)  # Mon 09:00 Manila again
    s = candidate_slots(now)
    assert end not in s and end - timedelta(hours=65, minutes=30) in s  # Fri 15:30 Manila


def test_short_rule_yields_one_slot(db):
    AvailabilityRule.objects.all().delete()
    AvailabilityRule.objects.create(weekday=0, start_time=time(9), end_time=time(9, 45))
    assert [s for s in candidate_slots(NOW) if s.date() == slot().date()] == [slot()]


def test_booking_throttle_boundary(client, frozen):
    for _ in range(5):
        assert client.post("/api/bookings/", {}, format="json").status_code == 400
    assert client.post("/api/bookings/", {}, format="json").status_code == 429


def test_xff_spoof_keyed_on_last_hop(client):
    for _ in range(5):
        client.post(
            "/api/bookings/", {}, format="json", headers={"X-Forwarded-For": "9.9.9.9, 1.1.1.1"}
        )
    r = client.post(
        "/api/bookings/", {}, format="json", headers={"X-Forwarded-For": "8.8.8.8, 1.1.1.1"}
    )
    assert r.status_code == 429
