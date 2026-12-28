from django.db import models


class Service(models.TextChoices):
    MANAGED_IT = "managed_it", "Managed IT services"
    CLOUD = "cloud", "Cloud and infrastructure"
    SOFTWARE = "software", "Custom software development"
    CYBERSECURITY = "cybersecurity", "Cybersecurity"
    TABULATION = "tabulation", "Tabulation Solutions"
    OTHER = "other", "Other"


class Budget(models.TextChoices):
    UNDER_50K = "under_50k", "Under ₱50,000"
    B50K_200K = "50k_200k", "₱50,000 to ₱200,000"
    B200K_500K = "200k_500k", "₱200,000 to ₱500,000"
    OVER_500K = "over_500k", "Over ₱500,000"
    NOT_SURE = "not_sure", "Not sure yet"


class Package(models.TextChoices):
    BASIC = "basic", "Basic"
    STANDARD = "standard", "Standard"
    PREMIUM = "premium", "Premium"


class Inquiry(models.Model):
    class Kind(models.TextChoices):
        CONTACT = "contact", "Contact"
        QUOTE = "quote", "Quote"

    class Status(models.TextChoices):
        NEW = "new", "New"
        IN_PROGRESS = "in_progress", "In progress"
        CLOSED = "closed", "Closed"

    kind = models.CharField(max_length=10, choices=Kind)
    name = models.CharField(max_length=100)
    email = models.EmailField(max_length=254)
    phone = models.CharField(max_length=30, blank=True, default="")
    company = models.CharField(max_length=150, blank=True, default="")
    service = models.CharField(max_length=20, choices=Service, blank=True, default="")
    budget = models.CharField(max_length=20, choices=Budget, blank=True, default="")
    # The event of a tabulation quote. The counts are text, so "10 to 15" is a valid answer.
    package = models.CharField(max_length=20, choices=Package, blank=True, default="")
    event_date = models.DateField(blank=True, null=True)
    venue = models.CharField(max_length=200, blank=True, default="")
    contestants = models.CharField(max_length=30, blank=True, default="")
    judges = models.CharField(max_length=30, blank=True, default="")
    rounds = models.CharField(max_length=30, blank=True, default="")
    message = models.TextField(blank=True, default="")
    consent = models.BooleanField()
    status = models.CharField(max_length=20, choices=Status, default=Status.NEW)
    project = models.ForeignKey(
        "projects.Project", on_delete=models.SET_NULL, blank=True, null=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "inquiries"

    def __str__(self) -> str:
        return f"{self.kind} #{self.pk}"
