from collections import defaultdict
from datetime import timedelta

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.paginator import EmptyPage, Paginator
from django.db import IntegrityError
from django.db.models import Case, CharField, Count, F, Func, IntegerField, Q, Sum, Value, When
from django.db.models.functions import Coalesce, Concat, Trunc
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.http import require_GET, require_POST

from backend import date_utils
from rb_url_trimmer import default_response_config

from .models import DailyClickStat, TrimmedUrl
from . import utils

User = get_user_model()

# ====================================
# user login
# ====================================
@require_POST
def login_user(request):
    try:
        data, err_response = utils.parse_json_body(request)
        if err_response:
            return err_response

        username = (data.get("username") or "").strip()
        password = data.get("password") or ""

        user = authenticate(request, username=username, password=password)
        if not user:
            return JsonResponse(
                default_response_config.INVALID_LOGIN_CREDENTIALS,
                status=400
            )

        login(request, user)
        request.session.set_expiry(86400)
        return JsonResponse({"successTitle": "User Authentication", "successMessage": "User logged in successfully."})
    except Exception as e:
        print(f"[API ERROR]- /login - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500,
            "errorTitle": "Internal Server Error",
            "errorMessage": e.__str__()
        }, status=500)

# ====================================
# user registration
# ====================================
@require_POST
def register_user(request):
    try:
        data, err_response = utils.parse_json_body(request)
        if err_response:
            return err_response

        first_name = (data.get("firstName") or "").strip()
        last_name = (data.get("lastName") or "").strip()
        username = (data.get("username") or "").strip()
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""

        if not username or not password:
            return JsonResponse(
                {
                    "errorCode": 400,
                    "errorTitle": "Invalid form.",
                    "errorMessage": "Username and password are required."
                },
                status=400
            )

        if User.objects.filter(username__iexact=username).exists():
            return JsonResponse(
                {
                    "errorCode": 400,
                    "errorTitle": "Username Not Available.",
                    "errorMessage": "Username already taken."
                },
                status=400
            )

        try:
            validate_password(password)
        except ValidationError as exc:
            return JsonResponse(
                {
                    "errorCode": 400,
                    "errorTitle": "Password Invalid.",
                    "error": exc.messages
                },
                status=400
            )

        user = User.objects.create_user(
            first_name=first_name,
            last_name=last_name,
            username=username,
            email=email,
            password=password,
        )
        login(request, user)
        request.session.set_expiry(86400)
        return JsonResponse(
            {"successTitle": "User Registration", "successMessage": "User account created Successfully."}, status=201
        )
    except Exception as e:
        print(f"[API ERROR]- /register - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500,
            "errorTitle": "Internal Server Error.",
            "errorMessage": e.__str__()
        }, status=500)

# ====================================
# user logout
# ====================================
@require_POST
def logout_user(request):
    try:
        logout(request)
        return JsonResponse({"successTitle": "User Logout", "successMessage": "User logged out successfully."})
    except Exception as e:
        print(f"[API ERROR]- /logout - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500,
            "errorTitle": "Logout Failed.",
            "errorMessage": e.__str__()
        }, status=500)

# ====================================
# get paginated user links api view
# ====================================
@require_GET
def get_user_links(request):
    try:
        if not request.user.is_authenticated:
            return JsonResponse(
                default_response_config.UNAUTHORIZED_PAGE_REQUEST,
                status=403
            )

        days_window = 30

        default_page_size = 10
        page_num = utils.parse_positive_int(request.GET.get("page"), default=1)
        raw_page_size = request.GET.get("pageSize")
        if raw_page_size is None:
            raw_page_size = request.GET.get("page_size")
        page_size = utils.parse_positive_int(
            raw_page_size,
            default=default_page_size,
            max_value=25,
        )

        today = timezone.localdate()
        start_date = today - timedelta(days=days_window - 1)
        date_range = [start_date + timedelta(days=offset) for offset in range(days_window)]

        user_links_qs = TrimmedUrl.objects.filter(user=request.user, is_deleted=False)
        window_clicks_key = f"clicks_{days_window}d"

        base_qs = user_links_qs.annotate(
            **{
                window_clicks_key: Coalesce(
                    Sum(
                        "daily_stats__clicks",
                        filter=Q(
                            daily_stats__date__gte=start_date,
                            daily_stats__date__lte=today,
                        ),
                    ),
                    0,
                    output_field=IntegerField(),
                )
            }
        ).order_by("-created_at", "-id")


        paginator = Paginator(base_qs, page_size)
        try:
            page_obj = paginator.page(page_num)
        except EmptyPage:
            page_obj = paginator.page(paginator.num_pages) if paginator.count > 0 else None
        page_links = list(page_obj) if page_obj else []

        link_ids = [link.id for link in page_links]
        stats_by_link = defaultdict(dict)
        if link_ids:
            stat_rows = DailyClickStat.objects.filter(
                short_url_id__in=link_ids,
                date__gte=start_date,
                date__lte=today,
            ).values_list("short_url_id", "date", "clicks")

            for short_url_id, stat_date, clicks in stat_rows:
                stats_by_link[short_url_id][stat_date] = clicks

        links_data = [
            {
                "short_code": link.short_code,
                "short_url": utils.build_url(request,f"/ut/{link.short_code}"),
                "original_url": link.original_url,
                "is_active": link.is_active,
                window_clicks_key: getattr(link, window_clicks_key),
                "total_clicks": link.clicks,
                "created_at": date_utils.format_readable_datetime(link.created_at.isoformat()),
                "analytics": utils.build_day_history(date_range, stats_by_link[link.id]),
            }
            for link in page_links
        ]

        response_payload = {
            "links": links_data,
        }

        current_page = page_obj.number if page_obj else 1
        has_next = page_obj.has_next() if page_obj else False
        has_previous = page_obj.has_previous() if page_obj else False
        response_payload["pagination"] = {
            "page": current_page,
            "pageSize": page_size,
            "totalItems": paginator.count,
            "totalPages": paginator.num_pages,
            "hasNext": has_next,
            "hasPrevious": has_previous,
            "nextPage": current_page + 1 if has_next else None,
            "previousPage": current_page - 1 if has_previous else None,
        }

        return JsonResponse({
            "successTitle": "User Links",
            "successMessage": "User links fetched successfully",
            "response": response_payload
        })
    except Exception as e:
        print(f"[API ERROR]- /get-user-links - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500,
            "errorTitle": "Internal Server Error",
            "errorMessage": e.__str__()
        }, status=500)


@require_GET
def get_all_user_links(request):
    try:
        if not request.user.is_authenticated:
            return JsonResponse(
                default_response_config.UNAUTHORIZED_PAGE_REQUEST,
                status=403
            )

        base_url = f"{request.scheme}://{request.get_host()}/ut/"
        tz = timezone.get_current_timezone()
        rows = list(
            TrimmedUrl.objects.filter(user=request.user, is_deleted=False)
            .annotate(
                short_url=Concat(Value(base_url), "short_code"),
                state=Case(
                    When(is_active=True, is_deleted=False, then=Value("active")),
                    When(is_active=False, is_deleted=False, then=Value("archive")),
                    default=Value("deleted"),
                    output_field=CharField(),
                ),
            )
            .order_by("-created_at", "-id")
            .values(
                "short_code",
                "short_url",
                "original_url",
                "state",
                "clicks",
                "created_at",
            )
        )

        return JsonResponse({
            "successTitle": "User Links",
            "successMessage": "User links fetched successfully",
            "response": {
                "links": rows
            }
        })
        
    except Exception as e:
            print(f"[API ERROR]- /get-all-user-links - {type(e).__name__} : {e.__str__()}")
            return JsonResponse({
                "errorCode": 500,
                "errorTitle": "Internal Server Error",
                "errorMessage": e.__str__()
            }, status=500)

# ====================================
# get link details api view
# ====================================
def get_user_link_details(request, short_code):
    try:
        if not request.user.is_authenticated:
            return JsonResponse(
                default_response_config.UNAUTHORIZED_PAGE_REQUEST,
                status=403
            )

        link_obj_response = TrimmedUrl.objects.filter(
            short_code=short_code
        ).first()
        if not link_obj_response:
            return JsonResponse(default_response_config.LINK_NOT_FOUND)
        if link_obj_response.user != request.user:
            return JsonResponse(
                default_response_config.UNAUTHORIZED_PAGE_REQUEST,
                status=403
            )

        now = timezone.now()
        start_date = (now - timedelta(days=29)).date()
        end_date = now.date()

        # Adjust model name/FK if your click log model differs (e.g., ClickEvent / LinkClick)
        daily_rows = (
            DailyClickStat.objects.filter(
                short_url=link_obj_response,
                date__gte=start_date,
                date__lte=end_date,
            )
            .values("date", "clicks")
            .order_by("date")
        )
        link_peak_day = (
            DailyClickStat.objects.filter(short_url=link_obj_response)
            .values("date")
            .annotate(total_clicks=Sum("clicks"))
            .order_by("-total_clicks", "-date")
            .first()
        )
        peak_clicks = {"date": "No Data Available", "clicks": 0 } if not link_peak_day else {"date": date_utils.format_readable_date(link_peak_day["date"]), "clicks": link_peak_day["total_clicks"] or 0 }
        counts_by_day = {row["date"]: row["clicks"] for row in daily_rows}
        max_count = max(counts_by_day.values(), default=0)

        analytics_30d = []
        for offset in range(30):
            day = start_date + timedelta(days=offset)
            count = counts_by_day.get(day, 0)
            tone = (
                "peak"
                if max_count > 0 and count == max_count
                else "soft" if count > 0 else "muted"
            )
            analytics_30d.append({
                "label": date_utils.format_readable_datetime(day.isoformat(), False),
                "value": count,
                "tone": tone,
            })

        return JsonResponse({
            "successTitle": "Link Details",
            "successMessage": f"Link Details fetched successfully for {short_code}",
            "response": {
                "short_code": link_obj_response.short_code,
                "short_url": utils.build_url(
                    request, f"/ut/{link_obj_response.short_code}"
                ),
                "original_url": link_obj_response.original_url,
                "is_active": link_obj_response.is_active,
                "created_at": date_utils.format_readable_datetime(
                    link_obj_response.created_at.isoformat()
                ),
                "total_clicks_count": link_obj_response.clicks,
                "peak_clicks": peak_clicks,
                "last_30_days_clicks_count": sum(item["value"] for item in analytics_30d),
                "impressions": analytics_30d,
            }
        })
    except Exception as e:
        print(f"[ERROR get_user_link_details] - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500,
            "errorTitle": "Internal Server Error.",
            "errorMessage": e.__str__()
        }, status=500)


# ====================================
# post req to create trim url
# ====================================
@require_POST
def create_trim_url(request):
    try:
        if not request.user.is_authenticated:
            return JsonResponse(default_response_config.UNAUTHORIZED_API_REQUEST, status=403)

        data, err_response = utils.parse_json_body(request)
        if err_response:
            return err_response

        raw_url = data.get("url")
        if not isinstance(raw_url, str) or not raw_url.strip():
            return JsonResponse(
                {
                    "errorCode": 400,
                    "errorTitle": "Invalid Form",
                    "errorMessage": "URL is required"
                },
                status=400
            )

        try:
            normalized_url = utils.normalize_url(raw_url)
        except ValidationError:
            return JsonResponse(
                {
                    "errorCode": 400,
                    "errorTitle": "Invalid Form",
                    "errorMessage": "Enter a valid https URL."
                },
                status=400
            )

        try:
            isExists = TrimmedUrl.objects.filter(user=request.user, original_url=normalized_url, is_deleted=False).first()
            if isExists:
                return JsonResponse({
                    "successTitle": "Already Exists",
                    "successMessage": "Requested URL already created.",
                    "response": {
                        "link": {
                            "short_code": isExists.short_code,
                            "short_url": utils.build_url(request, f"/ut/{isExists.short_code}/"),
                            "original_url": isExists.original_url,
                            "is_active": isExists.is_active,
                        }
                    },
                })
            trimmed = TrimmedUrl.objects.create(
                user=request.user,
                original_url=normalized_url,
                is_active=True,
            )
        except IntegrityError:
            return JsonResponse(
                {
                    "errorCode": 409,
                    "errorTitle": "Internal Server Error",
                    "errorMessage": "Could not generate a unique short link. Please try again."
                },
                status=409,
            )

        return JsonResponse(
            {
                "successTitle": "Create Link",
                "successMessage": f"Successfully created trimmed URL for '{trimmed.original_url}'",
                "response": {
                    "link": {
                        "short_code": trimmed.short_code,
                        "short_url": utils.build_url(request, f"/ut/{trimmed.short_code}/"),
                        "original_url": trimmed.original_url,
                        "is_active": trimmed.is_active,
                    },
                }
            },
            status=201,
        )
    except Exception as e:
        print(f"[API ERROR]- /create-trim-url - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500,
            "errorTitle": "Internal Server Error.",
            "errorMessage": e.__str__()
        }, status=500)

# ====================================
# archive trimmed url api view
# ====================================
@require_POST
def archive_trimmed_url(request):
    try:
        if not request.user.is_authenticated:
            return JsonResponse(default_response_config.UNAUTHORIZED_API_REQUEST, status=403)

        data, err_response = utils.parse_json_body(request)
        if err_response:
            return err_response

        short_code = (data.get("shortCode") or "").strip()
        if not short_code:
            return JsonResponse(
                {
                    "errorCode": 400,
                    "errorTitle": "Invalid Form",
                    "errorMessage": "shortCode is required."
                },
                status=400
            )

        to_active = bool(data.get("toActive", False))
        link = get_object_or_404(TrimmedUrl, short_code=short_code, user=request.user)

        now = timezone.now()
        link.is_active = to_active
        link.archive_at = None if to_active else now
        link.updated_at = now
        link.is_deleted = False
        link.deleted_at = None

        link.save(update_fields=["is_active", "archive_at", "updated_at", "is_deleted", "deleted_at"])

        return JsonResponse({
            "successTitle": "Activate Link" if to_active else "Archive Link",
            "successMessage": f"Successfully marked {short_code} as {'active' if to_active else 'archived'}",
        })
    except Exception as e:
        print(f"[API ERROR]- /archive-trimmed-url - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500,
            "errorTitle": "Internal Server Error.",
            "errorMessage": e.__str__()
        }, status=500)

# ====================================
# delete trim url api view
# ====================================
@require_POST
def delete_trimmed_url(request):
    try:
        if not request.user.is_authenticated:
            return JsonResponse(default_response_config.UNAUTHORIZED_API_REQUEST, status=403)
        
        data, err_response = utils.parse_json_body(request)
        if err_response:
            return err_response

        short_code = (data.get("shortCode") or "").strip()
        if not short_code:
            return JsonResponse(
                {
                    "errorCode": 400,
                    "errorTitle": "Invalid Form",
                    "errorMessage": "shortCode is required."
                },
                status=400
            )

        link = get_object_or_404(TrimmedUrl, short_code=short_code, user=request.user)

        now = timezone.now()
        link.is_active = False
        link.archive_at = None
        link.updated_at = now
        link.is_deleted = True
        link.deleted_at = now

        link.save(update_fields=["is_active", "archive_at", "updated_at", "is_deleted", "deleted_at"])
        
        return JsonResponse({
            "successTitle": "Delete Link",
            "successMessage": f"Successfully deleted {short_code}",
        })
    except Exception as e:
        print(f"[API ERROR]- /delete-trimmed-url - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500,
            "errorTitle": "Internal Server Error.",
            "errorMessage": e.__str__()
        }, status=500)

# ====================================
# get req for url redirection
# ====================================
@require_GET
def resolve_and_track_click(request, short_code: str):
    try:
        link = get_object_or_404(TrimmedUrl, short_code=short_code)

        if not link.is_active:
            return JsonResponse(
                {
                    "errorCode": 410,
                    "errorTitle": "Redirection Error.",
                    "errorMessage": "This link is deleted or archived."
                },
                status=410
            )

        if link.expires_at and timezone.now() >= link.expires_at:
            return JsonResponse(
                {
                    "errorCode": 410,
                    "errorTitle": "Redirection Error.",
                    "errorMessage": "This link has expired."
                },
                status=410
            )

        if not utils._is_safe_redirect_url(link.original_url):
            return JsonResponse(
                {
                    "errorCode": 400,
                    "errorTitle": "Unsafe URL.",
                    "errorMessage": "Unsafe destination URL."
                },
                status=400
            )

        today = timezone.localdate()

        TrimmedUrl.objects.filter(pk=link.pk).update(clicks=F("clicks") + 1)

        updated = DailyClickStat.objects.filter(short_url=link, date=today).update(
            clicks=F("clicks") + 1
        )
        if not updated:
            try:
                DailyClickStat.objects.get_or_create(
                    short_url=link,
                    date=today,
                    defaults={"clicks": 1},
                )
            except IntegrityError:
                DailyClickStat.objects.filter(short_url=link, date=today).update(
                    clicks=F("clicks") + 1
                )

        return JsonResponse(
            {
                "short_code": link.short_code,
                "original_url": link.original_url,
            }
        )
    except Exception as e:
        print(f"[API ERROR]- /resolve-and-track-click - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500,
            "errorTitle": "Internal Server Error.",
            "errorMessage": e.__str__()
        }, status=500)

# ====================================
# get user overview api view
# ====================================
@require_GET
def get_user_overview(request):
    try:
        if not request.user.is_authenticated:
            return JsonResponse(
                default_response_config.UNAUTHORIZED_API_REQUEST,
                status=403
            )

        user_links = TrimmedUrl.objects.filter(user=request.user)

        summary = user_links.aggregate(
            total_links_count=Count("id", filter=Q(is_deleted=False)) or 0,
            active_links_count=Count("id", filter=Q(is_active=True, is_deleted=False)) or 0,
            archived_links_count=Count("id", filter=Q(is_active=False, is_deleted=False)) or 0,
            deleted_links_count=Count("id", filter=Q(is_active=False,is_deleted=True)) or 0,
            total_clicks_count=Sum("clicks"),
        )

        top_link_obj = (
            user_links.filter(is_deleted=False).order_by("-clicks", "-id")
            .only("id", "short_code", "original_url", "clicks", "is_active")
            .first()
        )

        top_link = None
        if top_link_obj:
            today = timezone.localdate()
            start_date = today - timedelta(days=29)

            daily_rows = (
                DailyClickStat.objects.filter(
                    short_url=top_link_obj,
                    date__gte=start_date,
                    date__lte=today,
                )
                .values("date", "clicks")
                .order_by("date")
            )

            counts_by_day = {row["date"]: row["clicks"] for row in daily_rows}
            raw_days = [
                (start_date + timedelta(days=offset), counts_by_day.get(start_date + timedelta(days=offset), 0))
                for offset in range(30)
            ]
            max_clicks = max((clicks for _, clicks in raw_days), default=0)
            analytics_30d = []
            for idx, (day, clicks) in enumerate(raw_days):
                if clicks <= 0:
                    tone = "muted"
                else:
                    ratio = clicks / max_clicks if max_clicks > 0 else 0
                    tone = "peak" if (ratio >= 0.75 or idx == len(raw_days) - 1) else "soft"

                analytics_30d.append({
                    "label": date_utils.format_readable_datetime(day.isoformat(), False),
                    "value": clicks,
                    "tone": tone,
                })

            last_30_days_click_counts = sum(item["value"] for item in analytics_30d)
            top_link = {
                "short_code": top_link_obj.short_code,
                "short_url": utils.build_url(request, f"/ut/{top_link_obj.short_code}"),
                "original_url": top_link_obj.original_url,
                "total_clicks_count": top_link_obj.clicks,
                "clicks_count_30d": last_30_days_click_counts,
                "is_active": top_link_obj.is_active,
                "created_at": date_utils.format_readable_datetime(top_link_obj.created_at.isoformat()),
                "impressions_30d": analytics_30d,
            }

        return JsonResponse({
            "successTitle": "User Overview",
            "successMessage": "User overview fetched successfully.",
            "response": {
                "total_links_count": summary["total_links_count"] or 0,
                "active_links_count": summary["active_links_count"] or 0,
                "archived_links_count": summary["archived_links_count"] or 0,
                "deleted_links_count": summary["deleted_links_count"] or 0,
                "total_clicks_count": summary["total_clicks_count"] or 0,
                "top_link": top_link,
            }
        })
    except Exception as e:
        print(f"[API ERROR]- /get-user-overview - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500,
            "errorTitle": "Internal Server Error.",
            "errorMessage": e.__str__()
        }, status=500)

# ====================================
# get user link imp for 7/30d api view
# ====================================
@require_GET
def get_user_analytics(request):
    try:
        if not request.user.is_authenticated:
            return JsonResponse(default_response_config.UNAUTHORIZED_API_REQUEST, status=403)

        raw_days = request.GET.get("days")
        try:
            days_window = int(raw_days) if raw_days is not None and raw_days != "" else 7
        except (TypeError, ValueError):
            return JsonResponse({"errorCode": 400, "errorTitle":"Request Error.","errorMessage": "Invalid days parameter!"}, status=400)
        if days_window != 7 and days_window != 30 and days_window != 60:
            return JsonResponse({"errorCode": 400, "errorTitle":"Request Error.","errorMessage": "Analytics allowed only for 7, 30, and 60 days."}, status=400)


        today = timezone.localdate()
        start_date = today - timedelta(days=days_window - 1)
        user_links_qs = TrimmedUrl.objects.filter(user=request.user)
        basepath = utils.build_url(request, "")

        link_impressions = utils.build_dashboard_summary(
            request.user, user_links_qs, today, start_date, days_window, basepath
        )

        return JsonResponse({
            "successTitle": f"Link Analytics ({days_window} Days)",
            "successMessage": f"User link analytics fetched successfully for {days_window} days.",
            "response": link_impressions
        })
    except Exception as e:
        print(f"[API ERROR]- /get-user-analytics - {type(e).__name__} : {e.__str__()}")
        return JsonResponse({
            "errorCode": 500, "errorTitle":"Internal Server Error.",
            "errorMessage": e.__str__()
        }, status=500)
    
