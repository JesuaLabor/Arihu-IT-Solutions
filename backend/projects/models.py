import uuid

from django.core.validators import MaxValueValidator, MinValueValidator, URLValidator
from django.db import IntegrityError, models, transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils.text import slugify

from leads.models import Service


def image_path(instance, filename: str) -> str:
    return f"projects/{uuid.uuid4().hex}.webp"


def delete_after_commit(storage, name: str) -> None:
    # After commit, so a rolled-back save or delete never loses a picture.
    transaction.on_commit(lambda: storage.delete(name), robust=True)


def free_slug(model, title: str) -> str:
    """The slug of the title, with "-2", "-3" and so on when it is taken."""
    # Only letters, digits and hyphens: nginx matches no underscore. Cut to leave room for "-N".
    base = slugify(title.replace("_", "-"))[:130].strip("-") or "project"
    taken = set(model.objects.filter(slug__startswith=base).values_list("slug", flat=True))
    slug, n = base, 1
    while slug in taken:
        n += 1
        slug = f"{base}-{n}"
    return slug


class Project(models.Model):
    title = models.CharField(
        "Title",
        max_length=120,
        help_text="The name of the project. Name the client only if they agreed. "
        "The page address is made from the first title and does not change.",
    )
    slug = models.SlugField(max_length=140, unique=True, editable=False)
    service = models.CharField(
        "Kind of work",
        max_length=20,
        choices=Service,
        help_text="The service this project belongs to.",
    )
    summary = models.TextField(
        "Summary",
        max_length=600,
        help_text="Two or three sentences about the work. Up to 600 characters. "
        "Name clients or people only if they agreed.",
    )
    problem = models.TextField(
        "The problem",
        max_length=1200,
        blank=True,
        default="",
        help_text="What was hard or slow before. Optional.",
    )
    solution = models.TextField(
        "What we built",
        max_length=1200,
        blank=True,
        default="",
        help_text="What you made and how people use it. Optional.",
    )
    result = models.TextField(
        "The result",
        max_length=1200,
        blank=True,
        default="",
        help_text="Say what changed; numbers only if they are true. Optional.",
    )
    image = models.ImageField(
        "Picture",
        upload_to=image_path,
        # Also limits the name of the file being uploaded, so keep it generous.
        max_length=255,
        help_text="JPG, PNG or WebP, up to 15 MB. Wide pictures work best: the page shows "
        "the middle part in a 16:10 frame, and tall or square pictures whole. Give a logo its own "
        "background. Show faces, names or client data only with permission; for anyone "
        "under 18, a parent must agree.",
    )
    image_alt = models.CharField(
        "Picture description",
        max_length=200,
        help_text="What the picture shows, for visitors who cannot see it. "
        "Example: Score screen with sample names.",
    )
    client = models.CharField(
        "Client",
        max_length=150,
        blank=True,
        default="",
        help_text="Leave empty unless the client agreed to be named.",
    )
    year = models.PositiveSmallIntegerField(
        "Year",
        blank=True,
        null=True,
        validators=[MinValueValidator(1990), MaxValueValidator(2100)],
        help_text="The year the work was done. Optional.",
    )
    link = models.URLField(
        "Link",
        blank=True,
        default="",
        validators=[URLValidator(schemes=["http", "https"])],
        help_text="A web address where visitors can see the project. Optional.",
    )
    published = models.BooleanField(
        "Show on the website",
        default=True,
        help_text="Untick to hide the project. Its picture can still be opened by its address; "
        "delete the project to remove it.",
    )
    position = models.PositiveSmallIntegerField(
        "Order",
        default=0,
        help_text="Lower numbers come first and the first project gets the large spot. "
        "With the same number, the newest comes first.",
    )
    created_at = models.DateTimeField("Added", auto_now_add=True)

    class Meta:
        ordering = ["position", "-created_at", "-id"]

    def __str__(self) -> str:
        return self.title

    def save(self, *args, **kwargs) -> None:
        # The row lock makes two saves of one project take turns.
        with transaction.atomic():
            rows = Project.objects.select_for_update().filter(pk=self.pk)
            old, slug = (self.pk and rows.values_list("image", "slug").first()) or ("", "")
            # Not a new upload: keep what is stored, not a name read before another save.
            if old and self.image._committed:
                self.image = old
            if slug:
                self.slug = slug  # a shared link must keep working
                super().save(*args, **kwargs)
            else:
                self._save_with_new_slug(*args, **kwargs)
            if old and old != self.image.name:
                delete_after_commit(self.image.storage, old)

    def _save_with_new_slug(self, *args, **kwargs) -> None:
        for attempt in range(10):
            self.slug = free_slug(Project, self.title)
            try:
                # A savepoint, so the outer transaction survives a slug taken in the meantime.
                # The picture is already stored by then, and the retry keeps it.
                with transaction.atomic():
                    super().save(*args, **kwargs)
                return
            except IntegrityError:
                if attempt == 9 or not Project.objects.filter(slug=self.slug).exists():
                    raise


# A signal, not delete(): the admin's bulk "delete selected" never calls Model.delete().
@receiver(post_delete, sender=Project)
def delete_picture(sender, instance: Project, **kwargs) -> None:
    if instance.image:
        delete_after_commit(instance.image.storage, instance.image.name)
