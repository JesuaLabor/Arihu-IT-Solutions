from datetime import UTC, datetime, time

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import Client

from bookings.models import AvailabilityRule, Booking, ClosedDay
from leads.models import Inquiry

pytestmark = pytest.mark.django_db
START = datetime(2026, 12, 28, 1, 0, tzinfo=UTC)


def mk(status="confirmed", start=START):
    return Booking.objects.create(
        start=start, name="Ana", email="a@example.ph", topic="cloud", consent=True, status=status
    )


def test_clean_reconfirm_cancelled_on_taken_slot_raises():
    mk()
    cancelled = mk(status="cancelled")
    cancelled.status = "confirmed"
    with pytest.raises(ValidationError):
        cancelled.clean()


def test_clean_reconfirm_ok_when_slot_free_and_self_excluded():
    b = mk(status="cancelled")
    b.status = "confirmed"
    b.clean()
    b.save()
    b.clean()  # excludes itself


def test_clean_cancelled_on_taken_slot_is_allowed():
    mk()
    b = mk(status="cancelled")
    b.clean()


@pytest.fixture
def staff():
    u = get_user_model().objects.create_superuser("staff", "s@example.ph", "pw")
    c = Client()
    c.force_login(u)
    return c


def test_admin_anonymous_redirected_to_login():
    r = Client().get("/admin/leads/inquiry/")
    assert r.status_code == 302 and "/admin/login/" in r["Location"]


@pytest.mark.parametrize(
    "url",
    [
        "/admin/leads/inquiry/",
        "/admin/leads/inquiry/?kind=quote&status=new",
        "/admin/leads/inquiry/?q=ana",
        "/admin/bookings/booking/",
        "/admin/bookings/booking/?status=cancelled",
        "/admin/bookings/booking/?q=ana",
        "/admin/bookings/availabilityrule/",
        "/admin/bookings/closedday/",
    ],
)
def test_admin_changelists_return_200(staff, url):
    Inquiry.objects.create(
        kind="quote", name="Ana", email="a@example.ph", message="m", consent=True
    )
    mk()
    AvailabilityRule.objects.create(weekday=0, start_time=time(9), end_time=time(17))
    assert staff.get(url).status_code == 200


def test_admin_inquiry_search_and_filter_narrow_results(staff):
    Inquiry.objects.create(
        kind="quote", name="Zed Unique", email="z@example.ph", message="m", consent=True
    )
    Inquiry.objects.create(
        kind="contact", name="Qwerty Person", email="o@example.ph", message="m", consent=True
    )
    body = staff.get("/admin/leads/inquiry/?q=Unique").content.decode()
    assert "Zed Unique" in body and "Qwerty Person" not in body
    body = staff.get("/admin/leads/inquiry/?kind=contact").content.decode()
    assert "Qwerty Person" in body and "Zed Unique" not in body


def test_admin_booking_shows_start_in_manila(staff):
    mk()
    assert "2026-12-28 09:00" in staff.get("/admin/bookings/booking/").content.decode()


def test_availability_rule_change_reflected_in_slots_api(monkeypatch):
    from rest_framework.test import APIClient

    now = datetime(2026, 12, 26, 16, 0, tzinfo=UTC)  # Sunday 00:00 in Manila
    monkeypatch.setattr("django.utils.timezone.now", lambda: now)
    r = AvailabilityRule.objects.create(weekday=0, start_time=time(9), end_time=time(10))
    c = APIClient()
    monday = [s for s in c.get("/api/slots/").json() if s["start"].startswith("2026-12-28")]
    assert [s["start"] for s in monday] == ["2026-12-28T01:00:00Z", "2026-12-28T01:30:00Z"]
    r.end_time = time(11)
    r.save()
    assert len([s for s in c.get("/api/slots/").json() if s["start"].startswith("2026-12-28")]) == 4
    r.delete()
    assert c.get("/api/slots/").json() == []


def test_official_holidays_are_closed_from_the_start():
    days = {str(d) for d in ClosedDay.objects.values_list("date", flat=True)}
    assert len(days) == 20
    assert {"2026-12-30", "2026-12-31", "2027-01-01", "2027-03-25", "2027-12-25"} <= days
    assert "2027-02-25" not in days  # a special working day


def test_closing_a_day_in_the_admin_frees_no_booking_and_offers_no_time(staff, monkeypatch):
    from rest_framework.test import APIClient

    now = datetime(2026, 12, 26, 16, 0, tzinfo=UTC)  # Sunday 00:00 in Manila
    monkeypatch.setattr("django.utils.timezone.now", lambda: now)
    AvailabilityRule.objects.create(weekday=0, start_time=time(9), end_time=time(10))
    b = mk()

    def monday() -> list[str]:
        slots = APIClient().get("/api/slots/").json()
        return [s["start"] for s in slots if s["start"].startswith("2026-12-28")]

    assert monday() == ["2026-12-28T01:30:00Z"]
    r = staff.post("/admin/bookings/closedday/add/", {"date": "2026-12-28", "reason": ""})
    assert r.status_code == 302 and monday() == []
    b.refresh_from_db()
    assert b.status == "confirmed"
