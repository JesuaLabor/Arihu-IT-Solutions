import io
import logging

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from PIL import Image, ImageCms, ImageOps

log = logging.getLogger(__name__)

MAX_BYTES = 15 * 1024 * 1024
MAX_SIDE = 1600
# A small file can declare a huge picture, so the size is checked before decoding.
MAX_PIXELS = 60_000_000
SHARE_SIZE = (1200, 630)
ANTHRACITE = "#262A30"
BAD_PICTURE_MSG = "Please choose a JPG, PNG or WebP picture of up to 15 MB and 60 megapixels."


def to_srgb(img: Image.Image, icc: bytes) -> Image.Image:
    """Bake the colour profile into the pixels, so the profile itself is not published."""
    try:
        return ImageCms.profileToProfile(img, io.BytesIO(icc), ImageCms.createProfile("sRGB"))
    except ImageCms.PyCMSError as e:  # a broken profile is no reason to refuse the picture
        log.info("project picture colour profile ignored: %s", e)
        return img


def to_webp(upload) -> ContentFile:
    """Return the upload as an upright WebP of at most MAX_SIDE px without metadata."""
    out = io.BytesIO()
    try:
        upload.seek(0)
        with Image.open(upload, formats=("JPEG", "PNG", "WEBP")) as source:
            if source.width * source.height > MAX_PIXELS:
                raise ValueError("too many pixels")
            icc = source.info.get("icc_profile")
            # JPEG only: decode at reduced size. thumbnail() alone asks for a square at twice
            # MAX_SIDE, which a 4:3 photo from a 48 MP phone is too short to satisfy.
            source.draft(None, (MAX_SIDE, MAX_SIDE))
            img = source.convert("RGBA") if source.mode in ("P", "1") else source
            # thumbnail() cannot shrink 16-bit grey, and convert() clips it at 255: scale it first.
            if img.mode == "I;16":
                img = img.point(lambda v: v * (1 / 257)).convert("L")
            # Shrink before rotating, so no full-size copy is made.
            img.thumbnail((MAX_SIDE, MAX_SIDE))
            img = ImageOps.exif_transpose(img)
            mode = "RGBA" if img.has_transparency_data else "RGB"
            if img.mode != mode:
                if img.mode not in ("RGB", "RGBA"):
                    icc = None  # a CMYK or grey profile does not fit RGB pixels
                img = img.convert(mode)
            if icc:
                img = to_srgb(img, icc)
            img.save(out, "WEBP", quality=82, exif=b"", xmp=b"", icc_profile=None)
    except Exception as e:  # Pillow raises many types for broken files
        log.warning("project picture refused: %s", type(e).__name__)
        raise ValidationError(BAD_PICTURE_MSG) from e
    return ContentFile(out.getvalue(), name="picture.webp")


def share_jpeg(stored) -> bytes:
    """The picture for link previews: a wide one fills the frame, any other is shown whole."""
    with Image.open(stored) as source:
        img = source.convert("RGBA")
    if img.width > img.height:
        img = ImageOps.fit(img, SHARE_SIZE)
    else:
        img = ImageOps.contain(img, SHARE_SIZE)
    canvas = Image.new("RGB", SHARE_SIZE, ANTHRACITE)
    corner = ((SHARE_SIZE[0] - img.width) // 2, (SHARE_SIZE[1] - img.height) // 2)
    canvas.paste(img, corner, img)  # its own alpha as the mask
    out = io.BytesIO()
    canvas.save(out, "JPEG", quality=85)
    return out.getvalue()
