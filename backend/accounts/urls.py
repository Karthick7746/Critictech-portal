from django.urls import path
from .views import (
    LoginView,
    MeView,
    RefreshTokenView,
    UserListCreateView
)

urlpatterns = [
    path("login/", LoginView.as_view(), name="token_obtain_pair"),
    path("refresh/", RefreshTokenView.as_view(), name="token_refresh"),
    path("me/", MeView.as_view(), name="current_user"),
    path("users/", UserListCreateView.as_view(), name="user_list_create"),
]