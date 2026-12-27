import io
import struct

import pytest
from django.contrib.auth import get_user_model
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.test import Client
from PIL import Image

from projects.images import BAD_PICTURE_MSG, MAX_BYTES, to_webp
from projects.models import Project

pytestmark = pytest.mark.django_db
ADD = "/admin/projects/project/add/"
LIST = "/admin/projects/project/"
RED, BLUE = (255, 0, 0), (0, 0, 255)


@pytest.fixture
def staff():
    u = get_user_model().objects.create_superuser("staff", "s@example.com", "pw")
    c = Client()
    c.force_login(u)
    return c


def picture(format_="JPEG", size=(40, 20), **save) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, RED).save(out, format_, **save)
    return out.getvalue()


def sideways_jpeg() -> bytes:
    """4000x3000, red left half, tagged "rotate 90 clockwise", with GPS and XMP."""
    img = Image.new("RGB", (4000, 3000), BLUE)
    img.paste(RED, (0, 0, 2000, 3000))
    exif = Image.Exif()
    exif[0x0112] = 6
    exif[0x8825] = {1: "N", 2: (14.0, 35.0, 0.0)}
    out = io.BytesIO()
    img.save(out, "JPEG", exif=exif, xmp=b"<x:xmpmeta>secret</x:xmpmeta>")
    return out.getvalue()


def display_p3_profile() -> bytes:
    """A minimal ICC v2 matrix profile with the Display P3 primaries and gamma 2.2."""

    def xyz(*values):
        return b"XYZ \0\0\0\0" + struct.pack(">3i", *(round(v * 65536) for v in values))

    curve = b"curv\0\0\0\0" + struct.pack(">IH2x", 1, round(2.2 * 256))
    tags = {
        b"wtpt": xyz(0.9642, 1.0, 0.8249),
        b"rXYZ": xyz(0.5151, 0.2412, -0.0011),
        b"gXYZ": xyz(0.2920, 0.6922, 0.0419),
        b"bXYZ": xyz(0.1571, 0.0666, 0.7841),
        b"rTRC": curve,
        b"gTRC": curve,
        b"bTRC": curve,
    }
    table, body, offset = b"", b"", 128 + 4 + 12 * len(tags)
    for name, tag in tags.items():
        table += struct.pack(">4sII", name, offset + len(body), len(tag))
        body += tag
    header = bytearray(128)
    struct.pack_into(">I", header, 0, offset + len(body))
    header[8:24] = b"\x02\x10\0\0mntrRGB XYZ "
    header[36:40] = b"acsp"
    header[68:80] = xyz(0.9642, 1.0, 0.8249)[8:]
    return bytes(header) + struct.pack(">I", len(tags)) + table + body


@pytest.mark.parametrize("mode", ["RGB", "RGBA"])
def test_wide_gamut_colours_are_converted_and_the_profile_is_dropped(mode):
    pixel = (200, 100, 60, 128)[: len(mode)]
    source = io.BytesIO()
    Image.new(mode, (40, 20), pixel).save(source, "PNG", icc_profile=display_p3_profile())
    with Image.open(to_webp(source)) as img:
        assert img.mode == mode and "icc_profile" not in img.info
        stored = img.getpixel((10, 10))
    # The same colour expressed in sRGB; alpha is untouched.
    assert stored == pytest.approx((216, 93, 43, 128)[: len(mode)], abs=4)


def test_broken_profile_is_ignored():
    data = picture(icc_profile=b"not a profile" * 100)
    with Image.open(to_webp(io.BytesIO(data))) as img:
        assert "icc_profile" not in img.info and img.getpixel((10, 10))[0] > 200


@pytest.mark.parametrize(
    ("size", "orientation", "stored_size"),
    [((40, 20), 1, (40, 20)), ((40, 20), 6, (20, 40)), ((7000, 100), 1, (1600, 23))],
    ids=["small", "rotated", "shrunk"],
)
def test_16_bit_grey_png_keeps_its_brightness(size, orientation, stored_size):
    exif = Image.Exif()
    exif[0x0112] = orientation
    source = io.BytesIO()
    Image.new("I;16", size, 32768).save(source, "PNG", exif=exif)
    with Image.open(to_webp(source)) as img:
        assert img.size == stored_size
        assert img.getpixel((10, 10)) == pytest.approx((128, 128, 128), abs=3)


def form(data: bytes | None = None, name="photo.jpg", **extra) -> dict:
    fields = {
        "title": "Scoring",
        "service": "software",
        "summary": "A summary.",
        "image_alt": "Score screen",
        "published": "on",
        "position": "0",
        **extra,
    }
    if data is not None:
        fields["image"] = SimpleUploadedFile(name, data)
    return fields


def test_public_list_is_published_only_ordered_and_matches_contract():
    def mk(title, **kw):
        return Project.objects.create(
            title=title, service="cloud", summary="s", image="projects/a.webp", image_alt="a", **kw
        )

    mk("second", position=1)
    mk("older", position=0)
    newer = mk("newer", position=0)
    mk("hidden", published=False)
    body = Client().get("/api/projects/").json()
    assert [p["title"] for p in body] == ["newer", "older", "second"]
    assert body[0] == {
        "id": newer.pk,
        "slug": "newer",
        "title": "newer",
        "service": "cloud",
        "summary": "s",
        "image": "/media/projects/a.webp",
        "image_alt": "a",
        "client": "",
        "year": None,
        "link": "",
    }


def test_admin_upload_is_upright_small_webp_without_metadata(staff):
    source = sideways_jpeg()
    with Image.open(io.BytesIO(source)) as img:
        assert img.getexif()[0x0112] == 6 and img.getexif().get_ifd(0x8825)

    assert staff.post(ADD, form(source)).status_code == 302

    name = Project.objects.get().image.name
    assert name.startswith("projects/") and name.endswith(".webp") and "photo" not in name
    with default_storage.open(name) as f, Image.open(f) as img:
        assert img.format == "WEBP" and img.size == (1200, 1600)
        assert not img.getexif() and not {"exif", "xmp"} & img.info.keys()
        top, bottom = img.getpixel((600, 100)), img.getpixel((600, 1500))
    assert top[0] > 200 and top[2] < 60  # the left half is now on top
    assert bottom[2] > 200 and bottom[0] < 60


def test_large_jpeg_is_never_decoded_at_full_size(monkeypatch):
    decoded, resize = [], Image.Image.resize

    def spy(self, *args, **kwargs):
        decoded.append(self.size)
        return resize(self, *args, **kwargs)

    monkeypatch.setattr(Image.Image, "resize", spy)
    to_webp(io.BytesIO(picture(size=(8000, 6000))))
    assert decoded == [(4000, 3000)]


@pytest.mark.parametrize("fmt", ["PNG", "WEBP"])
def test_admin_accepts_png_and_webp_without_upscaling(staff, fmt):
    long_name = "n" * 180 + "." + fmt.lower()
    assert staff.post(ADD, form(picture(fmt), long_name)).status_code == 302
    with Image.open(Project.objects.get().image.path) as img:
        assert img.format == "WEBP" and img.size == (40, 20)


@pytest.mark.parametrize(
    ("name", "data"),
    [
        ("photo.heic", b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic"),
        ("logo.svg", b'<svg xmlns="http://www.w3.org/2000/svg"/>'),
        ("anim.gif", picture("GIF")),
        ("renamed.jpg", picture("GIF")),
        ("notes.jpg", b"just text"),
        ("empty.jpg", b""),
        ("cut.jpg", picture(size=(400, 400))[:400]),
        ("huge.jpg", picture() + b"0" * MAX_BYTES),
        ("vast.png", picture("PNG", size=(8000, 7600))),
    ],
    ids=[
        "heic",
        "svg",
        "gif",
        "gif-as-jpg",
        "text",
        "empty",
        "truncated",
        "oversized",
        "too-many-pixels",
    ],
)
def test_admin_refuses_bad_pictures_with_one_message(staff, name, data):
    r = staff.post(ADD, form(data, name))
    assert r.status_code == 200 and not Project.objects.exists()
    assert r.context["adminform"].form.errors == {"image": [BAD_PICTURE_MSG]}


def test_admin_form_restricts_file_types_and_link_scheme(staff):
    assert 'accept="image/jpeg,image/png,image/webp"' in staff.get(ADD).content.decode()
    for link in ("javascript:alert(1)", "ftp://example.com/x"):
        r = staff.post(ADD, form(picture(), link=link))
        assert list(r.context["adminform"].form.errors) == ["link", "image"]
        assert "choose the picture again" in r.context["adminform"].form.errors["image"][0]
    assert not Project.objects.exists()
    staff.post(ADD, form(picture()))
    change = f"{LIST}{Project.objects.get().pk}/change/"
    r = staff.post(change, form(link="ftp://example.com/x"))  # nothing picked, nothing lost
    assert list(r.context["adminform"].form.errors) == ["link"]


def test_replace_delete_and_hide(staff, django_capture_on_commit_callbacks):
    def post(url, data):
        with django_capture_on_commit_callbacks(execute=True):
            assert staff.post(url, data).status_code == 302

    post(ADD, form(picture()))
    p = Project.objects.get()
    first, stored = p.image.name, p.image.read()
    change = f"{LIST}{p.pk}/change/"

    post(change, form(title="Renamed"))
    p.refresh_from_db()
    assert p.image.name == first and default_storage.open(first).read() == stored

    post(change, form(picture(), published=""))
    p.refresh_from_db()
    assert p.image.name != first and not default_storage.exists(first)
    assert Client().get("/api/projects/").json() == []

    post(f"{LIST}{p.pk}/delete/", {"post": "yes"})
    assert not default_storage.exists(p.image.name)

    post(ADD, form(picture()))
    post(ADD, form(picture()))
    names = [x.image.name for x in Project.objects.all()]
    ids = [x.pk for x in Project.objects.all()]
    post(LIST, {"action": "delete_selected", "_selected_action": ids, "post": "yes"})
    assert not Project.objects.exists()
    assert not any(default_storage.exists(n) for n in names)


def test_admin_accepts_multi_frame_phone_jpeg(staff):
    exif = Image.Exif()
    exif[0x0112] = 6
    other = Image.new("RGB", (40, 20), BLUE)
    data = picture(format_="MPO", save_all=True, append_images=[other], exif=exif)
    with Image.open(io.BytesIO(data)) as img:
        assert img.format == "MPO"

    assert staff.post(ADD, form(data)).status_code == 302
    with Image.open(Project.objects.get().image.path) as img:
        assert img.size == (20, 40) and img.getpixel((10, 20))[0] > 200  # first frame, upright


def test_admin_change_page_and_editing_from_the_list(staff, django_capture_on_commit_callbacks):
    staff.post(ADD, form(picture()))
    p = Project.objects.get()
    assert 'href="/projects/scoring"' in staff.get(f"{LIST}{p.pk}/change/").content.decode()
    data = {
        "form-TOTAL_FORMS": "1",
        "form-INITIAL_FORMS": "1",
        "form-0-id": str(p.pk),
        "form-0-position": "5",
        "_save": "Save",
    }
    with django_capture_on_commit_callbacks(execute=True):
        assert staff.post(LIST, data).status_code == 302
    name = p.image.name
    p.refresh_from_db()
    assert p.position == 5 and not p.published and p.image.name == name
    assert default_storage.exists(name) and Client().get("/api/projects/").json() == []


def test_admin_list_title_and_anonymous(staff):
    body = staff.get(f"{LIST}?q=x&published__exact=1&service__exact=cloud").content.decode()
    assert "Arihu IT Solutions" in body and "Django administration" not in body
    assert 'href="/favicon.svg"' in body  # our base_site.html override is in use
    assert "Admin portal" in staff.get("/admin/").content.decode()
    r = Client().get(ADD)
    assert r.status_code == 302 and "/admin/login/" in r["Location"]


def test_rolled_back_replace_keeps_the_old_picture(staff, django_capture_on_commit_callbacks):
    staff.post(ADD, form(picture()))
    p = Project.objects.get()
    old = p.image.name
    with django_capture_on_commit_callbacks(execute=True), pytest.raises(RuntimeError):
        with transaction.atomic():
            p.image = SimpleUploadedFile("new.webp", picture("WEBP"))
            p.save()
            assert p.image.name != old
            raise RuntimeError
    assert default_storage.exists(old)
    assert Project.objects.get().image.name == old


def test_saving_a_stale_copy_keeps_the_newer_picture(staff, django_capture_on_commit_callbacks):
    staff.post(ADD, form(picture()))
    stale, fresh = Project.objects.get(), Project.objects.get()
    with django_capture_on_commit_callbacks(execute=True):
        fresh.image = SimpleUploadedFile("new.webp", picture("WEBP"))
        fresh.save()
        stale.title = "Renamed"
        stale.save()
    p = Project.objects.get()
    assert p.title == "Renamed" and p.image.name == fresh.image.name
    assert default_storage.exists(p.image.name)
