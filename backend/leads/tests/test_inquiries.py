from datetime import UTC, date, datetime, timedelta

import pytest
from django.conf import settings
from django.core import mail
from rest_framework.test import APIClient

from leads.models import Inquiry
from projects.models import Project

URL = "/api/inquiries/"
OK = {
    "kind": "quote", "name": "Ana Cruz", "email": "ana@example.ph", "phone": "",
    "company": "Brgy. San Isidro", "service": "software", "budget": "under_50k",
    "message": "A records system.", "consent": True, "website": "",
}  # fmt: skip
EVENT = {
    **{k: v for k, v in OK.items() if k not in ("budget", "message")},
    "service": "tabulation", "package": "standard",
    "event_date": str(date.today() + timedelta(days=60)), "venue": "Municipal gym",
    "contestants": "10 to 15", "judges": "5", "rounds": "3",
}  # fmt: skip


@pytest.fixture
def client() -> APIClient:
    return APIClient()


def test_create_sends_staff_email(client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        r = client.post(URL, OK, format="json")
    assert r.status_code == 201
    i = Inquiry.objects.get()
    assert r.json() == {"id": i.pk} and i.status == "new"
    assert len(mail.outbox) == 1
    m = mail.outbox[0]
    assert (m.to, m.reply_to) == ([settings.STAFF_EMAIL], ["ana@example.ph"])
    assert all(
        t in m.subject + m.body for t in ("quote", "Ana Cruz", "ana@example.ph", "A records system")
    )
    assert "Event date" not in m.body


def test_read_only_fields_ignored(client):
    client.post(URL, {**OK, "status": "closed", "id": 99}, format="json")
    assert Inquiry.objects.get().status == "new"


@pytest.mark.parametrize(
    ("patch", "field"),
    [
        ({"kind": "x"}, "kind"),
        ({"name": "   "}, "name"),
        ({"name": "a" * 101}, "name"),
        ({"email": "nope"}, "email"),
        ({"message": ""}, "message"),
        ({"message": "a" * 5001}, "message"),
        ({"phone": "1" * 31}, "phone"),
        ({"company": "c" * 151}, "company"),
        ({"service": "bogus"}, "service"),
        ({"budget": "bogus"}, "budget"),
        ({"phone": None}, "phone"),
        ({"consent": False}, "consent"),
        ({"consent": None}, "consent"),
    ],
)
def test_validation_400(client, patch, field):
    r = client.post(URL, {**OK, **patch}, format="json")
    assert r.status_code == 400 and field in r.json()
    assert Inquiry.objects.count() == 0


def test_consent_message(client):
    r = client.post(URL, {**OK, "consent": False}, format="json")
    assert r.json()["consent"] == ["You must agree to the privacy notice."]


def test_budget_rejected_on_contact(client):
    r = client.post(URL, {**OK, "kind": "contact"}, format="json")
    assert r.status_code == 400
    assert r.json() == {"budget": ["Budget is only allowed for quote requests."]}
    assert (
        client.post(URL, {**OK, "kind": "contact", "budget": ""}, format="json").status_code == 201
    )


def test_honeypot(client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        r = client.post(URL, {**OK, "website": " spam ", "email": "bad"}, format="json")
    assert r.status_code == 201 and r.json() == {"id": 0}
    assert Inquiry.objects.count() == 0 and mail.outbox == []


def test_form_encoded_415(client):
    r = client.post(URL, "a=b", content_type="application/x-www-form-urlencoded")
    assert r.status_code == 415 and "detail" in r.json()


def test_malformed_json_400(client):
    r = client.post(URL, "{bad", content_type="application/json")
    assert r.status_code == 400 and "detail" in r.json()


def test_throttle_6th_is_429_even_if_invalid(client):
    for _ in range(5):
        assert client.post(URL, {}, format="json").status_code == 400
    r = client.post(URL, OK, format="json")
    assert r.status_code == 429 and "Retry-After" in r.headers


def test_throttle_uses_forwarded_for(client):
    for _ in range(5):
        client.post(URL, OK, format="json", headers={"X-Forwarded-For": "1.1.1.1"})
    r = client.post(URL, OK, format="json", headers={"X-Forwarded-For": "2.2.2.2"})
    assert r.status_code == 201


def test_email_failure_still_201(client, django_capture_on_commit_callbacks, monkeypatch):
    def boom(*a, **k):
        raise OSError("smtp down")

    monkeypatch.setattr("django.core.mail.EmailMessage.send", boom)
    with django_capture_on_commit_callbacks(execute=True):
        assert client.post(URL, OK, format="json").status_code == 201


def make_project(**kw) -> Project:
    return Project.objects.create(
        title="Score screen", service="software", summary="s", image_alt="a", **kw
    )


def test_inquiry_keeps_its_project_and_names_it_to_staff(
    client, django_capture_on_commit_callbacks
):
    p = make_project()
    with django_capture_on_commit_callbacks(execute=True):
        assert client.post(URL, {**OK, "project": p.slug}, format="json").status_code == 201
    assert Inquiry.objects.get().project == p
    assert "Project: Score screen\n" in mail.outbox[0].body
    assert "Score screen" not in mail.outbox[0].subject
    p.delete()
    assert Inquiry.objects.get().project is None


@pytest.mark.parametrize("slug", ["", "nope", "score-screen", "Bad Slug", "a\x00b", 7, ["x"]])
def test_unknown_hidden_or_bad_slug_is_ignored(client, slug):
    make_project(published=False)
    assert client.post(URL, {**OK, "project": slug}, format="json").status_code == 201
    assert Inquiry.objects.get().project is None


def test_admin_shows_the_project_and_saves_without_one(client, admin_client):
    p = make_project()
    client.post(URL, {**OK, "project": p.slug}, format="json")
    client.post(URL, OK, format="json")
    assert "Score screen" in admin_client.get("/admin/leads/inquiry/").content.decode()
    without = Inquiry.objects.get(project=None)
    data = {k: v for k, v in OK.items() if k not in ("website", "consent")}
    data |= {"consent": "on", "status": "closed", "project": ""}
    r = admin_client.post(f"/admin/leads/inquiry/{without.pk}/change/", data)
    assert r.status_code == 302


def test_event_quote_is_saved_and_sent_to_staff(client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        assert client.post(URL, EVENT, format="json").status_code == 201
    i = Inquiry.objects.get()
    fields = ("package", "venue", "contestants", "judges", "rounds")
    assert {f: getattr(i, f) for f in fields} == {f: EVENT[f] for f in fields}
    assert str(i.event_date) == EVENT["event_date"] and i.message == ""
    body = mail.outbox[0].body
    assert f"Event date: {i.event_date:%A, %d %B %Y}\n" in body
    for line in ("Package: Standard", "Venue: Municipal gym", "Contestants: 10 to 15"):
        assert f"{line}\n" in body


def test_event_quote_needs_only_its_date(client):
    only_date = {k: v for k, v in EVENT.items() if k not in ("package", "venue", "contestants")}
    assert client.post(URL, only_date, format="json").status_code == 201
    r = client.post(URL, {**OK, "service": "tabulation"}, format="json")
    assert r.status_code == 400
    assert r.json() == {"event_date": ["Please choose the event date."]}


def test_event_date_may_be_today_in_manila_but_not_before(client, monkeypatch):
    # 00:30 on 28 December in Manila, still the 27th in UTC.
    now = datetime(2026, 12, 27, 16, 30, tzinfo=UTC)
    monkeypatch.setattr("django.utils.timezone.now", lambda: now)
    r = client.post(URL, {**EVENT, "event_date": "2026-12-27"}, format="json")
    assert r.status_code == 400
    assert r.json() == {"event_date": ["Please choose a date that has not passed."]}
    r = client.post(URL, {**EVENT, "event_date": "2026-12-28"}, format="json")
    assert r.status_code == 201


@pytest.mark.parametrize(
    ("patch", "field"),
    [
        ({"package": "gold"}, "package"),
        ({"event_date": "14 Feb"}, "event_date"),
        ({"venue": "v" * 201}, "venue"),
        ({"contestants": "1" * 31}, "contestants"),
    ],
)
def test_event_validation_400(client, patch, field):
    r = client.post(URL, {**EVENT, **patch}, format="json")
    assert r.status_code == 400 and list(r.json()) == [field]


@pytest.mark.parametrize("patch", [{"service": "cloud"}, {"service": ""}, {"kind": "contact"}])
def test_event_details_only_on_a_tabulation_quote(client, patch):
    r = client.post(URL, {**EVENT, "message": "Hi", **patch}, format="json")
    assert r.status_code == 400
    assert set(r.json()) == {"package", "event_date", "venue", "contestants", "judges", "rounds"}


def test_a_message_is_needed_without_an_event(client):
    no_message = {k: v for k, v in OK.items() if k != "message"}
    r = client.post(URL, no_message, format="json")
    assert r.status_code == 400 and r.json() == {"message": ["Please enter a message."]}


def test_staff_can_save_an_event_quote_without_a_message(client, admin_client):
    client.post(URL, EVENT, format="json")
    i = Inquiry.objects.get()
    assert "Municipal gym" in admin_client.get(f"/admin/leads/inquiry/{i.pk}/change/").text
    data = {k: v for k, v in EVENT.items() if k not in ("website", "consent")}
    data |= {"consent": "on", "status": "closed", "message": "", "budget": "", "project": ""}
    r = admin_client.post(f"/admin/leads/inquiry/{i.pk}/change/", data)
    assert r.status_code == 302
    i.refresh_from_db()
    assert (i.status, i.venue) == ("closed", "Municipal gym")


@pytest.mark.parametrize(
    ("user", "port", "expected"),
    [
        ("", "", (1025, False, False)),  # Mailpit
        ("me@example.ph", "", (587, False, True)),
        ("me@example.ph", "465", (465, True, False)),
        ("me@example.ph", "2525", (2525, False, True)),
    ],
)
def test_a_mailbox_password_is_never_sent_unencrypted(monkeypatch, user, port, expected):
    import importlib

    from config import settings as mod

    monkeypatch.setenv("EMAIL_HOST", "smtp.example.ph")
    monkeypatch.setenv("EMAIL_PORT", port)
    monkeypatch.setenv("EMAIL_HOST_USER", user)
    monkeypatch.setenv("EMAIL_HOST_PASSWORD", "dummy")
    importlib.reload(mod)
    try:
        assert (mod.EMAIL_HOST_USER, mod.EMAIL_HOST_PASSWORD) == (user, "dummy")
        assert (mod.EMAIL_PORT, mod.EMAIL_USE_SSL, mod.EMAIL_USE_TLS) == expected
    finally:
        monkeypatch.undo()
        importlib.reload(mod)
