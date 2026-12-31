from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from backend import views

urlpatterns = [
    path('register/', views.register_user, name='registerUser'),
    path('login/', views.login_user, name='loginUser'),
    path('logout/', views.logout_user, name='logoutUser'),
    # links api
    path("links/get/user-links/", views.get_user_links, name="getUserLinks"),
    path("links/get/user-links/all/", views.get_all_user_links, name="getAllUserLinks"),
    path("links/get/<str:short_code>/details/", views.get_user_link_details, name="getUserLinkDetails"),
    path("links/create/", views.create_trim_url, name="createLink"),
    path("links/archive-trimmed-url/", views.archive_trimmed_url, name="archiveTrimmedUrl"),
    path("links/delete/", views.delete_trimmed_url, name="deleteTrimmedUrl"),
    path("links/<str:short_code>/resolve/", views.resolve_and_track_click, name="resolveLink"),
    # users api
    path("users/overview/", views.get_user_overview, name="getUserOverview"),
    path("users/analytics/", views.get_user_analytics, name="getUserAnalytics"),
]