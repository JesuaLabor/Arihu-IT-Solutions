import io
from unittest import mock

import pytest
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import Client
from PIL import Image

from projects import models
from projects.models import Project

from .test_projects import ADD, LIST, RED, form, picture, staff  # noqa: F401

pytestmark = pytest.mark.django_db
ANTHRACITE = (38, 42, 48)


def make(title="Score screen", **kw) -> Project:
    fields = {"service": "cloud", "summary": "s", "image": "projects/a.webp", "image_alt": "a"}
    return Project.objects.create(title=title, **{**fields, **kw})


def upload(mode, size, colour) -> SimpleUploadedFile:
    out = io.BytesIO()
    Image.new(mode, size, colour).save(out, "WEBP", lossless=True)
    return SimpleUploadedFile("p.webp", out.getvalue())


@pytest.mark.parametrize(
    ("title", "slugs"),
    [
        ("Tally & Score!", ["tally-score", "tally-score-2", "tally-score-3"]),
        ("snake_case_app", ["snake-case-app", "snake-case-app-2"]),
        ("!!! ???", ["project", "project-2"]),
        ("\ufb03" * 120, ["ffi" * 43 + "f", "ffi" * 43 + "f-2"]),  # grows when normalised
    ],
    ids=["plain", "underscores", "empty", "long"],
)
def test_slug_from_title(title, slugs):
    assert [make(title).slug for _ in slugs] == slugs


def test_slug_never_changes():
    p = make("First name")
    p.title, p.slug = "Second name", "tampered"
    p.save()
    p.refresh_from_db()
    assert p.slug == "first-name"


def test_slug_taken_in_the_meantime_is_retried_and_keeps_the_picture():
    make("Same")
    real = models.free_slug
    stale = iter(["same"])  # what a second add reads before the first one commits
    with mock.patch.object(models, "free_slug", lambda *a: next(stale, None) or real(*a)):
        p = make("Same", image=upload("RGB", (40, 20), RED))
    assert p.slug == "same-2" and Project.objects.count() == 2
    assert default_storage.exists(p.image.name)
    assert len(default_storage.listdir("projects")[1]) == 1


def test_detail_and_hidden_everywhere():
    p = make(problem="Slow.", solution="An app.", image=upload("RGB", (40, 20), RED))
    body = Client().get(f"/api/projects/{p.slug}/").json()
    assert (body["slug"], body["problem"], body["solution"], body["result"]) == (
        "score-screen",
        "Slow.",
        "An app.",
        "",
    )
    assert body["image"].startswith("/media/")
    Project.objects.filter(pk=p.pk).update(published=False)
    for slug in (p.slug, "nope"):
        assert Client().get(f"/api/projects/{slug}/").status_code == 404
        assert Client().get(f"/api/projects/{slug}/share.jpg").status_code == 404
        r = Client().get(f"/api/projects/{slug}/share-tags/")
        assert r.status_code == 200 and r.content == b""
    assert Client().get("/api/projects/").json() == []


def test_share_tags_are_absolute_and_escaped():
    p = make(
        'A "b" </title><script>x</script> <!--# include virtual="/x" -->',
        summary='Line one\r\n\r\n  "two" <b>',
        image_alt="it's <here>",
    )
    r = Client().get(
        f"/api/projects/{p.slug}/share-tags/",
        headers={"host": "localhost:18080", "accept": "text/html"},
    )
    body = r.content.decode()
    assert r.status_code == 200 and r["Content-Type"].startswith("text/html")
    assert "<script" not in body and "<!--" not in body and "<b>" not in body
    assert "A &quot;b&quot; &lt;/title&gt;&lt;script&gt;" in body
    assert 'content="Line one &quot;two&quot; &lt;b&gt;"' in body
    assert 'content="it&#x27;s &lt;here&gt;"' in body
    base = "http://localhost:18080"
    assert f'property="og:url" content="{base}/projects/{p.slug}"' in body
    assert f'property="og:image" content="{base}/api/projects/{p.slug}/share.jpg"' in body
    assert body.count("<meta ") == 10
    secure = Client().get(
        f"/api/projects/{p.slug}/share-tags/",
        headers={"host": "127.0.0.1:18080", "x-forwarded-proto": "https"},
    )
    assert b'content="https://127.0.0.1:18080/projects/' in secure.content


@pytest.mark.parametrize(
    ("mode", "size", "colour", "edge", "centre"),
    [
        ("RGB", (160, 100), RED, RED, RED),  # wide: fills the frame
        ("RGB", (100, 160), RED, ANTHRACITE, RED),  # tall: whole
        ("RGB", (100, 100), RED, ANTHRACITE, RED),  # square: whole
        ("RGBA", (160, 100), (255, 0, 0, 0), ANTHRACITE, ANTHRACITE),  # see-through logo
    ],
    ids=["wide", "tall", "square", "transparent"],
)
def test_share_picture(mode, size, colour, edge, centre):
    p = make(image=upload(mode, size, colour))
    r = Client().get(f"/api/projects/{p.slug}/share.jpg", headers={"accept": "image/*"})
    assert r.status_code == 200 and r["Content-Type"] == "image/jpeg"
    assert r["Cache-Control"] == "public, max-age=86400"
    with Image.open(io.BytesIO(r.content)) as img:
        assert img.format == "JPEG" and img.size == (1200, 630)
        assert img.getpixel((5, 315)) == pytest.approx(edge, abs=4)
        assert img.getpixel((600, 315)) == pytest.approx(centre, abs=4)


def test_share_picture_without_its_file_is_404():
    p = make(image="projects/gone.webp")
    r = Client().get(f"/api/projects/{p.slug}/share.jpg")
    assert r.status_code == 404 and "Cache-Control" not in r


def test_admin_story_fieldset_and_view_on_site(staff):  # noqa: F811
    page = staff.get(ADD).content.decode()
    assert "The story (optional)" in page and 'name="slug"' not in page
    assert staff.post(ADD, form(picture(), result="Faster.")).status_code == 302
    p = Project.objects.get()
    assert (p.slug, p.result) == ("scoring", "Faster.")
    assert 'href="/projects/scoring"' in staff.get(f"{LIST}{p.pk}/change/").content.decode()
    r = staff.post(f"{LIST}{p.pk}/change/", form(problem="x" * 1201))
    assert list(r.context["adminform"].form.errors) == ["problem"]


@pytest.mark.django_db(transaction=True)
def test_migration_fills_slugs_for_existing_projects():
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    try:
        executor.migrate([("projects", "0001_initial")])
        state = executor.loader.project_state([("projects", "0001_initial")])
        old = state.apps.get_model("projects", "Project")
        for title in ("Same", "Same", "Same 2", "***"):
            old.objects.create(title=title, service="cloud", summary="s", image_alt="a")
        executor = MigrationExecutor(connection)
        executor.migrate(latest)
        assert list(Project.objects.order_by("pk").values_list("slug", flat=True)) == [
            "same",
            "same-2",
            "same-2-2",
            "project",
        ]
    finally:
        MigrationExecutor(connection).migrate(latest)
