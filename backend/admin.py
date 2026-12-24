from django.contrib import admin
from .models import DailyClickStat, TrimmedUrl


@admin.register(TrimmedUrl)
class ShortenedURLAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "short_code",
        "original_url",
        "user",
        "is_custom",
        "is_active",
        "is_deleted",
        "clicks",
        "expires_at",
        "created_at",
    )
    list_filter = ("is_custom", "is_active", "created_at", "expires_at")
    search_fields = ("short_code", "original_url", "user__username", "user__email")
    readonly_fields = ("id", "clicks", "created_at", "updated_at")
    ordering = ("-created_at",)
    list_per_page = 25

    fieldsets = (
        (
            "Link Details",
            {
                "fields": (
                    "id",
                    "user",
                    "original_url",
                    "short_code",
                    "is_custom",
                )
            },
        ),
        (
            "Status & Analytics",
            {
                "fields": (
                    "is_active",
                    "is_deleted",
                    "clicks",
                    "expires_at",
                )
            },
        ),
        (
            "Timestamps",
            {
                "fields": ("created_at", "updated_at", "archive_at", "deleted_at"),
                "classes": ("collapse",),
            },
        ),
    )

@admin.register(DailyClickStat)
class DailyClickStatAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "short_code_display",
        "original_url_display",
        "date",
        "clicks",
    )
    list_filter = ("date",)
    search_fields = ("short_url__short_code", "short_url__original_url")
    date_hierarchy = "date"
    ordering = ("-date", "-clicks")
    list_select_related = ("short_url",)
    readonly_fields = ("clicks",)
    autocomplete_fields = ("short_url",)
    list_per_page = 30

    @admin.display(description="Short Code", ordering="short_url__short_code")
    def short_code_display(self, obj: DailyClickStat) -> str:
        return obj.short_url.short_code

    @admin.display(description="Original URL", ordering="short_url__original_url")
    def original_url_display(self, obj: DailyClickStat) -> str:
        return obj.short_url.original_url