from django.urls import path
from . import views

urlpatterns = [
    path('', views.homepage, name='homepage'),
    path('login/', views.login_page, name="loginPage"),
    path('dashboard/<str:username>/', views.user_dashboard, name="userDashboard"),
    path('dashboard/<str:username>/links/', views.user_links, name="userLinks"),
    path('dashboard/<str:username>/links/<str:short_code>/', views.user_link_details, name="userLinkDetails"),
    path("trim-url/", views.trim_url, name="trimUrl"),
    path("privacy/", views.privacy_view, name="privacy"),
    path("terms/", views.terms_view, name="terms"),
    path("ut/<str:short_code>/", views.redirect_page_view, name="redirect"),
]