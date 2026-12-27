from django import forms
from django.contrib import admin
from django.contrib.admin.widgets import AdminFileWidget
from django.core.files.uploadedfile import UploadedFile
from django.db import models

from .images import BAD_PICTURE_MSG, MAX_BYTES, to_webp
from .models import Project


class ProjectForm(forms.ModelForm):
    class Meta:
        # Not forms.ImageField: that opens the upload with every format Pillow knows.
        field_classes = {"image": forms.FileField}
        widgets = {
            "image": AdminFileWidget(attrs={"accept": "image/jpeg,image/png,image/webp"}),
        }
        error_messages = {"image": {"empty": BAD_PICTURE_MSG}}

    def clean_image(self):
        image = self.cleaned_data.get("image")
        # An unchanged picture is the stored file, not an upload: leave it as it is.
        if not isinstance(image, UploadedFile):
            return image
        if image.size > MAX_BYTES:
            raise forms.ValidationError(BAD_PICTURE_MSG)
        return to_webp(image)

    # full_clean, not clean(): the model's validators (the link scheme) run after clean().
    def full_clean(self):
        super().full_clean()
        picked = self.add_prefix("image") in self.files
        if picked and self.errors and "image" not in self.errors:
            self.add_error(
                "image",
                "Please choose the picture again: it is not kept when another field has a mistake.",
            )


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    form = ProjectForm
    formfield_overrides = {models.URLField: {"assume_scheme": "https"}}
    list_display = ("title", "service", "year", "published", "position")
    list_editable = ("published", "position")
    list_filter = ("published", "service")
    search_fields = ("title", "client")
    fieldsets = (
        (
            None,
            {
                "fields": (
                    "title",
                    "service",
                    "summary",
                    "image",
                    "image_alt",
                    "client",
                    "year",
                    "link",
                    "published",
                    "position",
                )
            },
        ),
        ("The story (optional)", {"fields": ("problem", "solution", "result")}),
    )

    def view_on_site(self, obj: Project) -> str:
        return f"/projects/{obj.slug}"
