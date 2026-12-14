from django.urls import path
from .views import (
    AdminUserDetailView,
    AdminUserListCreateView,
    AttendanceCorrectionListCreateView,
    AttendanceCorrectionReviewView,
    AttendanceListView,
    CheckInView,
    CheckOutView,
    LeaveRequestListCreateView,
    LeaveReviewView,
    MyAvailabilityView,
    ReportExportView,
    TeamAvailabilityListView,
)

urlpatterns = [
    path("attendance/", AttendanceListView.as_view(), name="attendance_list"),
    path("attendance/check-in/", CheckInView.as_view(), name="attendance_check_in"),
    path("attendance/check-out/", CheckOutView.as_view(), name="attendance_check_out"),
    path(
        "attendance/corrections/",
        AttendanceCorrectionListCreateView.as_view(),
        name="attendance_correction_list_create",
    ),
    path(
        "attendance/corrections/<int:pk>/review/",
        AttendanceCorrectionReviewView.as_view(),
        name="attendance_correction_review",
    ),
    path("availability/me/", MyAvailabilityView.as_view(), name="my_availability"),
    path("availability/team/", TeamAvailabilityListView.as_view(), name="team_availability"),
    path("leaves/", LeaveRequestListCreateView.as_view(), name="leave_list_create"),
    path("leaves/<int:pk>/review/", LeaveReviewView.as_view(), name="leave_review"),
    path("admin/users/", AdminUserListCreateView.as_view(), name="admin_user_list_create"),
    path("admin/users/<int:pk>/", AdminUserDetailView.as_view(), name="admin_user_detail"),
    path("reports/export/", ReportExportView.as_view(), name="report_export"),
]