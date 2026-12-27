from django.db import migrations, models
from django.utils.text import slugify


# A copy of projects.models.free_slug as it was: a migration must not change with live code.
def free_slug(model, title):
    base = slugify(title.replace("_", "-"))[:130].strip("-") or "project"
    taken = set(model.objects.filter(slug__startswith=base).values_list("slug", flat=True))
    slug, n = base, 1
    while slug in taken:
        n += 1
        slug = f"{base}-{n}"
    return slug


def fill_slugs(apps, schema_editor):
    Project = apps.get_model("projects", "Project")
    # Oldest first, so the first of two equal titles gets the plain slug.
    for pk, title in Project.objects.order_by("pk").values_list("pk", "title"):
        Project.objects.filter(pk=pk).update(slug=free_slug(Project, title))


def story_field(label, help_text):
    return models.TextField(
        blank=True, default="", help_text=help_text, max_length=1200, verbose_name=label
    )


class Migration(migrations.Migration):
    dependencies = [("projects", "0001_initial")]

    operations = [
        migrations.AlterField(
            model_name="project",
            name="title",
            field=models.CharField(
                help_text="The name of the project. Name the client only if they agreed. "
                "The page address is made from the first title and does not change.",
                max_length=120,
                verbose_name="Title",
            ),
        ),
        # Nullable while empty: unique allows many NULLs but not many "".
        migrations.AddField(
            model_name="project",
            name="slug",
            field=models.SlugField(editable=False, max_length=140, null=True, unique=True),
        ),
        migrations.RunPython(fill_slugs, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="project",
            name="slug",
            field=models.SlugField(editable=False, max_length=140, unique=True),
        ),
        migrations.AddField(
            model_name="project",
            name="problem",
            field=story_field("The problem", "What was hard or slow before. Optional."),
        ),
        migrations.AddField(
            model_name="project",
            name="solution",
            field=story_field("What we built", "What you made and how people use it. Optional."),
        ),
        migrations.AddField(
            model_name="project",
            name="result",
            field=story_field(
                "The result", "Say what changed; numbers only if they are true. Optional."
            ),
        ),
    ]
