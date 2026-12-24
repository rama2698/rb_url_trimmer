import string
from django.conf import settings
from django.db import models
from django.utils import timezone

BASE62_ALPHABET = string.digits + string.ascii_lowercase + string.ascii_uppercase
BASE62_BASE = len(BASE62_ALPHABET)

# Keep this large constant fixed in settings once in production
SECRET = getattr(settings, "SHORTENER_SECRET", 987654321012345)


def encode_base62(num: int) -> str:
    if num < 0:
        raise ValueError("Cannot Base62-encode a negative integer.")
    if num == 0:
        return BASE62_ALPHABET[0]

    chars = []
    while num > 0:
        num, rem = divmod(num, BASE62_BASE)
        chars.append(BASE62_ALPHABET[rem])
    return "".join(reversed(chars))


class TrimmedUrl(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="shortened_urls",
        null=True,
        blank=True,
    )
    original_url = models.URLField(max_length=2048)
    short_code = models.CharField(max_length=24, unique=True, db_index=True, blank=True)
    is_custom = models.BooleanField(default=False)
    clicks = models.PositiveBigIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    is_deleted = models.BooleanField(default=False)
    archive_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.short_code or 'unsaved'} -> {self.original_url}"

    @property
    def is_expired(self) -> bool:
        return bool(self.expires_at and timezone.now() >= self.expires_at)

    def build_short_code(self) -> str:
        if self.id is None:
            raise ValueError("Cannot build short_code before self.id is assigned.")
        obfuscated_id = self.id ^ SECRET
        return encode_base62(obfuscated_id)

    def save(self, *args, **kwargs):
        is_new = self.pk is None and not self.short_code
        super().save(*args, **kwargs)

        if is_new and not self.short_code:
            self.short_code = self.build_short_code()
            save_kwargs = dict(kwargs)
            save_kwargs.pop("force_insert", None)
            save_kwargs.pop("force_update", None)
            if "update_fields" in save_kwargs and save_kwargs["update_fields"] is not None:
                save_kwargs["update_fields"] = list(set(save_kwargs["update_fields"]) | {"short_code"})
            super().save(*args, **save_kwargs)

class DailyClickStat(models.Model):
    short_url = models.ForeignKey(
        "TrimmedUrl",
        on_delete=models.CASCADE,
        related_name="daily_stats",
    )
    date = models.DateField(default=timezone.localdate, db_index=True)
    clicks = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["short_url", "date"],
                name="unique_daily_click_per_url",
            )
        ]
        indexes = [
            models.Index(fields=["short_url", "-date"]),
        ]
        ordering = ["-date"]

    def __str__(self) -> str:
        return f"{self.short_url.short_code} | {self.date}: {self.clicks}"