from datetime import timedelta
import json
from urllib.parse import urlparse

from django.core.validators import URLValidator
from django.db.models import Q
from django.db.models.aggregates import Count, Sum
from django.http import JsonResponse
from django.utils.encoding import force_str

from backend.models import DailyClickStat
from backend import date_utils
from rb_url_trimmer import default_response_config

# ====================================
# url validator
# ====================================
url_validator = URLValidator(schemes=["http", "https"])

# ====================================
# url builder from request
# ====================================
def build_url(request, relative_path=""):
    base_url = request.build_absolute_uri("/").rstrip("/")
    return f"{base_url}{relative_path}"

# ====================================
# parse body to json
# ====================================
def parse_json_body(request):
    try:
        data = json.loads(force_str(request.body or "{}"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, JsonResponse(
            default_response_config.INVALID_JSON,
            status=400
        )

    if not isinstance(data, dict):
        return None, JsonResponse(
            default_response_config.PAYLOAD_NOT_JSON,
            status=400
        )
    return data, None

# ====================================
# check if url is safe
# ====================================
def is_safe_redirect_url(url: str) -> bool:
    parsed = urlparse(url)
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)

# ====================================
# normalize url
# ====================================
def normalize_url(raw_url: str) -> str:
    cleaned = raw_url.strip()
    if not cleaned:
        return ""
    if "://" not in cleaned and "." in cleaned:
        cleaned = f"https://{cleaned}"
    url_validator(cleaned)
    return cleaned

# ====================================
# build day wise click hostory
# ====================================
def build_day_history(date_range, day_counts, min_pct=2):
    max_count = max(day_counts.values(), default=0)
    history = []

    for idx, day in enumerate(date_range):
        count = day_counts.get(day, 0)
        if max_count <= 0 or count <= 0:
            height_pct = min_pct
            tone = "muted"
        else:
            ratio = count / max_count
            height_pct = max(min_pct, round(ratio * 100))
            if ratio >= 0.75 or idx == len(date_range) - 1:
                tone = "peak"
            elif ratio >= 0.45:
                tone = "soft"
            else:
                tone = "muted"

        history.append(
            {
                "date": date_utils.format_readable_datetime(day.isoformat(), False),
                "click_counts": count,
                "height_pct": height_pct,
                "tone": tone,
            }
        )

    return history

# ====================================
# parse +ve int
# ====================================
def parse_positive_int(raw_value, default: int, max_value: int | None = None) -> int:
    try:
        val = int(raw_value)
        if val < 1:
            return default
        if max_value is not None:
            return min(val, max_value)
        return val
    except (TypeError, ValueError):
        return default

# ====================================
# calculate PCT
# ====================================
def calc_growth_pct(current: int, previous: int) -> float:
    if previous <= 0:
        return 100.0 if current > 0 else 0.0
    return round(((current - previous) / previous) * 100, 1)

# ====================================
# build dashboard summary data
# ====================================
def build_dashboard_summary(user, user_links_qs, today, start_date, days_window, shortUrlBasepath=""):
    # Links created & archived in the selected period
    period_links_qs = user_links_qs.filter(
        created_at__date__gte=start_date,
        created_at__date__lte=today,
    )
    link_counts = period_links_qs.aggregate(
        created_links_count=Count("id") or 0,
        archived_links_count=Count("id", filter=Q(is_active=False, is_deleted=False)) or 0,
        deleted_links_count=Count("id", filter=Q(is_active=False, is_deleted=True)) or 0,
    )

    # Daily clicks in current period from DailyClickStat
    stats_qs = DailyClickStat.objects.filter(
        short_url__user=user,
        short_url__is_deleted=False,
        date__gte=start_date,
        date__lte=today,
    )

    daily_rows = (
        stats_qs.values("date")
        .annotate(clicks=Sum("clicks"))
        .order_by("date")
    )
    clicks_by_day = {row["date"]: int(row["clicks"] or 0) for row in daily_rows}

    raw_days = [
        (
            start_date + timedelta(days=offset),
            clicks_by_day.get(start_date + timedelta(days=offset), 0),
        )
        for offset in range(days_window)
    ]
    max_clicks = max((clicks for _, clicks in raw_days), default=0)

    analytics = []
    for idx, (day, clicks) in enumerate(raw_days):
        if clicks <= 0:
            tone = "muted"
        else:
            ratio = clicks / max_clicks if max_clicks > 0 else 0
            tone = "peak" if (ratio >= 0.75 or idx == len(raw_days) - 1) else "soft"

        analytics.append(
            {
                "label": date_utils.format_readable_datetime(day.isoformat(), False),
                "value": clicks,
                "tone": tone,
            }
        )

    total_clicks = sum(clicks for _, clicks in raw_days)

    # Previous window of equal length for % growth
    prev_end = start_date - timedelta(days=1)
    prev_start = prev_end - timedelta(days=days_window - 1)
    prev_clicks = (
        DailyClickStat.objects.filter(
            short_url__user=user,
            date__gte=prev_start,
            date__lte=prev_end,
        ).aggregate(total=Sum("clicks"))["total"]
        or 0
    )
    growth_pct = calc_growth_pct(total_clicks, int(prev_clicks))

    # Top 5 links by clicks in this period
    top_link_rows = (
        stats_qs.values(
            "short_url_id",
            "short_url__short_code",
            "short_url__original_url",
            "short_url__is_active",
            "short_url__clicks",
            "short_url__created_at",
        )
        .annotate(period_clicks=Sum("clicks"))
        .order_by("-period_clicks", "-short_url_id")[:5]
    )

    top_links = [
        {
            "short_code": row["short_url__short_code"],
            "short_url": f"{shortUrlBasepath}/ut/{row['short_url__short_code']}",
            "original_url": row["short_url__original_url"],
            "is_active": row["short_url__is_active"],
            "total_clicks_count": int(row["short_url__clicks"] or 0),
            "period_clicks_count": int(row["period_clicks"] or 0),
            "created_at": date_utils.format_readable_datetime(row["short_url__created_at"].isoformat()),
        }
        for row in top_link_rows
    ]

    return {
        "created_links_count": link_counts["created_links_count"] or 0,
        "archived_links_count": link_counts["archived_links_count"] or 0,
        "deleted_links_count": link_counts["deleted_links_count"] or 0,
        "total_clicks_count": total_clicks,
        "clicks_growth": {
            "trend": "up" if growth_pct > 0 else 'down' if growth_pct < 0 else 'equal',
            "growth": growth_pct,
            "previous_period_clicks": int(prev_clicks)
        },
        "impressions": analytics,
        "top_links": top_links,
    }