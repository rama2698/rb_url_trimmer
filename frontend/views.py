from django.contrib.auth.decorators import login_required
from django.shortcuts import render
from django.urls import reverse
from . import utils

from rb_url_trimmer import default_response_config

# ====================================
# homepage view
# ====================================
def homepage(request):
    return render(request, "pages/home.html")

# ====================================
# login view
# ====================================
def login_page(request):
    return render(request, "pages/login.html")

# ====================================
# user dashboard view
# ====================================
@login_required(login_url="loginPage")
def user_dashboard(request, username: str):
    try:
        if str(request.user) != username:
            return render(
                request,
                "custom-error.html",
                default_response_config.UNAUTHORIZED_PAGE_REQUEST
            )
        cookie_header = request.META.get("HTTP_COOKIE")
        user_overview_url = request.build_absolute_uri(reverse("getUserOverview"))

        user_overview_response = utils.fetch_json_url(
            user_overview_url,
            cookie_header=cookie_header
        )
        if "errorMessage" in user_overview_response:
            return render(
                request,
                "custom-error.html",
                {
                    "errorCode": user_overview_response.get("errorCode"),
                    "errorTitle": user_overview_response.get("errorTitle"),
                    "errorMessage": user_overview_response.get("errorMessage")
                }
            )

        return render(
            request,
            "pages/dashboard.html",
            {
                "overview": user_overview_response,
            },
        )
    except Exception as e:
        print(f"[ERROR get_user_link_details] - {type(e).__name__} : {e.__str__()}")
        return render(request, "custom-error.html", {
            "errorCode": 500,
            "errorTitle": "Internal Server Error",
            "errorMessage": e.__str__()
        })

# ====================================
# user links view
# ====================================
@login_required(login_url="loginpage")
def user_links(request, username: str):
    try:
        if str(request.user) != username:
            return render(
                request,
                "custom-error.html",
                default_response_config.UNAUTHORIZED_PAGE_REQUEST
            )
        cookie_header = request.META.get("HTTP_COOKIE")
        links_url = request.build_absolute_uri(reverse("getUserLinks"))

        page = request.GET.get("page", 1)
        page_size = request.GET.get("pageSize") or request.GET.get("page_size") or 10

        user_links_response = utils.fetch_json_url(
            links_url,
            cookie_header=cookie_header,
            params={"page": page, "pageSize": page_size},
        )
        if "errorMessage" in user_links_response:
            return render(
                request,
                "custom-error.html",
                {
                    "errorCode": user_links_response.get("errorCode"),
                    "errorTitle": user_links_response.get("errorTitle"),
                    "errorMessage": user_links_response.get("errorMessage")
                }
            )

        return render(
            request,
            "pages/user-links.html",
            user_links_response,
        )
    except Exception as e:
        print(f"[ERROR get_user_link_details] - {type(e).__name__} : {e.__str__()}")
        return render(request, "custom-error.html", {
            "errorCode": 500,
            "errorTitle": "Internal Server Error",
            "errorMessage": e.__str__()
        })

# ====================================
# user link detail view
# ====================================
@login_required(login_url="loginPage")
def user_link_details(request, username, short_code):
    try:
        if str(request.user) != username:
            return render(
                request,
                "custom-error.html",
                default_response_config.UNAUTHORIZED_PAGE_REQUEST
            )

        cookie_header = request.META.get("HTTP_COOKIE")
        user_link_details_url = request.build_absolute_uri(
            reverse("getUserLinkDetails", kwargs={"short_code": short_code})
        )
        user_link_details = utils.fetch_json_url(
            user_link_details_url,
            cookie_header=cookie_header
        )

        if "errorMessage" in user_link_details:
            return render(
                request,
                "custom-error.html",
                {
                    "errorCode": user_link_details["errorCode"],
                    "errorTitle": user_link_details["errorTitle"],
                    "errorMessage": user_link_details["errorMessage"]
                }
            )
        
        return render(request, 'pages/link-details.html', user_link_details)
    except Exception as e:
        print(f"[ERROR get_user_link_details] - {type(e).__name__} : {e.__str__()}")
        return render(request, "custom-error.html", {
            "errorCode": e.state,
            "errorTitle": "Internal Server Error",
            "errorMessage": e.__str__()
        })

# ====================================
# trim URL view
# ====================================
@login_required(login_url="loginPage")
def trim_url(request):
    return render(request, "pages/trim-url.html")

# ====================================
# privacy view
# ====================================
def privacy_view(request):
    return render(request, "pages/privacy.html")

# ====================================
# terms view
# ====================================
def terms_view(request):
    return render(request, "pages/terms.html")

# ====================================
# redirect short URL view
# ====================================
def redirect_page_view(request, short_code: str):
    return render(
        request,
        "pages/redirect.html",
        {"short_code": short_code},
    )
