from rest_framework.negotiation import BaseContentNegotiation
from rest_framework.renderers import JSONRenderer

import csv
import io

from django.contrib.auth import get_user_model
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    AttendanceCorrectionRequest,
    AttendanceRecord,
    AvailabilityStatus,
    LeaveRequest,
)
from .permissions import IsAdminOrManager
from .serializers import (
    AttendanceCorrectionRequestSerializer,
    AttendanceCorrectionReviewSerializer,
    AttendanceRecordSerializer,
    AvailabilityStatusSerializer,
    CheckInSerializer,
    CheckOutSerializer,
    LeaveRequestSerializer,
    LeaveReviewSerializer,
)

User = get_user_model()


class AttendanceListView(generics.ListAPIView):
    serializer_class = AttendanceRecordSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = AttendanceRecord.objects.select_related("employee")
        if getattr(user, "role", None) in ["ADMIN", "MANAGER"]:
            return qs
        return qs.filter(employee=user)


class CheckInView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = CheckInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        today = timezone.localdate()
        now = timezone.now()
        work_mode = serializer.validated_data["work_mode"]
        note = serializer.validated_data["check_in_note"]

        record, created = AttendanceRecord.objects.get_or_create(
            employee=request.user,
            date=today,
            defaults={
                "check_in": now,
                "work_mode": work_mode,
                "status": AttendanceRecord.Status.PRESENT,
                "check_in_note": note,
            },
        )
        if not created:
            if record.check_in:
                return Response(
                    {"detail": "Already checked in for today."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            record.check_in = now
            record.work_mode = work_mode
            record.status = AttendanceRecord.Status.PRESENT
            record.check_in_note = note
            record.save()

        return Response(
            AttendanceRecordSerializer(record).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class CheckOutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = CheckOutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        today = timezone.localdate()
        try:
            record = AttendanceRecord.objects.get(employee=request.user, date=today)
        except AttendanceRecord.DoesNotExist:
            return Response(
                {"detail": "No check-in record found for today."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if not record.check_in:
            return Response(
                {"detail": "Cannot check out before checking in."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        record.check_out = timezone.now()
        if serializer.validated_data["check_out_note"]:
            record.check_out_note = serializer.validated_data["check_out_note"]
        record.save()

        return Response(AttendanceRecordSerializer(record).data, status=status.HTTP_200_OK)


class AttendanceCorrectionListCreateView(generics.ListCreateAPIView):
    serializer_class = AttendanceCorrectionRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = AttendanceCorrectionRequest.objects.select_related(
            "employee", "reviewed_by", "attendance_record"
        )
        if getattr(user, "role", None) in ["ADMIN", "MANAGER"]:
            return qs
        return qs.filter(employee=user)

    def perform_create(self, serializer):
        req_date = serializer.validated_data.get("date") or timezone.localdate()
        record = AttendanceRecord.objects.filter(
            employee=self.request.user, date=req_date
        ).first()
        serializer.save(
            employee=self.request.user,
            date=req_date,
            attendance_record=record,
        )


class AttendanceCorrectionReviewView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrManager]

    def post(self, request, pk):
        try:
            correction = AttendanceCorrectionRequest.objects.select_related(
                "employee", "attendance_record"
            ).get(pk=pk)
        except AttendanceCorrectionRequest.DoesNotExist:
            return Response(
                {"detail": "Attendance correction request not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = AttendanceCorrectionReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_status = serializer.validated_data["status"]
        correction.status = new_status
        correction.reviewer_comment = serializer.validated_data["reviewer_comment"]
        correction.reviewed_by = request.user
        correction.save()

        if new_status == AttendanceCorrectionRequest.Status.APPROVED:
            record, _ = AttendanceRecord.objects.get_or_create(
                employee=correction.employee,
                date=correction.date,
                defaults={"status": correction.requested_status},
            )
            if correction.requested_check_in is not None:
                record.check_in = correction.requested_check_in
            if correction.requested_check_out is not None:
                record.check_out = correction.requested_check_out
            record.status = correction.requested_status
            record.save()

        return Response(
            AttendanceCorrectionRequestSerializer(correction).data,
            status=status.HTTP_200_OK,
        )


class MyAvailabilityView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        avail, _ = AvailabilityStatus.objects.get_or_create(employee=request.user)
        return Response(AvailabilityStatusSerializer(avail).data)

    def _update_avail(self, request):
        avail, _ = AvailabilityStatus.objects.get_or_create(employee=request.user)
        serializer = AvailabilityStatusSerializer(avail, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def put(self, request):
        return self._update_avail(request)

    def patch(self, request):
        return self._update_avail(request)


class TeamAvailabilityListView(generics.ListAPIView):
    queryset = AvailabilityStatus.objects.select_related("employee").order_by("employee__username")
    serializer_class = AvailabilityStatusSerializer
    permission_classes = [permissions.IsAuthenticated]


class LeaveRequestListCreateView(generics.ListCreateAPIView):
    serializer_class = LeaveRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = LeaveRequest.objects.select_related("employee", "reviewed_by")
        if getattr(user, "role", None) in ["ADMIN", "MANAGER"]:
            return qs
        return qs.filter(employee=user)

    def perform_create(self, serializer):
        serializer.save(employee=self.request.user)


class LeaveReviewView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrManager]

    def post(self, request, pk):
        try:
            leave = LeaveRequest.objects.get(pk=pk)
        except LeaveRequest.DoesNotExist:
            return Response(
                {"detail": "Leave request not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = LeaveReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        leave.status = serializer.validated_data["status"]
        leave.reviewer_comment = serializer.validated_data["reviewer_comment"]
        leave.reviewed_by = request.user
        leave.save()

        return Response(LeaveRequestSerializer(leave).data, status=status.HTTP_200_OK)


class AdminUserListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _is_admin(self, user):
        return bool(
            getattr(user, "is_superuser", False)
            or getattr(user, "is_staff", False)
            or str(getattr(user, "role", "")).upper() in ["ADMIN", "MANAGER"]
        )

    def get(self, request):
        if not self._is_admin(request.user):
            return Response(
                {"detail": "Admin or Manager access required."},
                status=status.HTTP_403_FORBIDDEN,
            )
        qs = User.objects.all().order_by("id")
        data = [
            {
                "id": u.id,
                "username": u.username,
                "email": u.email,
                "role": getattr(u, "role", "EMPLOYEE"),
                "is_active": u.is_active,
            }
            for u in qs
        ]
        return Response(data, status=status.HTTP_200_OK)

    def post(self, request):
        if not self._is_admin(request.user):
            return Response(
                {"detail": "Admin or Manager access required."},
                status=status.HTTP_403_FORBIDDEN,
            )
        username = (request.data.get("username") or "").strip()
        email = (request.data.get("email") or "").strip()
        password = request.data.get("password") or "CriticTech@123"
        role = (request.data.get("role") or "EMPLOYEE").upper()

        if not username:
            return Response(
                {"detail": "Username is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if User.objects.filter(username=username).exists():
            return Response(
                {"detail": "Username already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.create_user(username=username, email=email, password=password)
        if hasattr(user, "role"):
            user.role = role
        if role == "ADMIN":
            user.is_staff = True
        user.save()

        return Response(
            {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "role": getattr(user, "role", role),
                "is_active": user.is_active,
            },
            status=status.HTTP_201_CREATED,
        )


class AdminUserDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _is_admin(self, user):
        return bool(
            getattr(user, "is_superuser", False)
            or getattr(user, "is_staff", False)
            or str(getattr(user, "role", "")).upper() in ["ADMIN", "MANAGER"]
        )

    def patch(self, request, pk):
        if not self._is_admin(request.user):
            return Response(
                {"detail": "Admin or Manager access required."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            target_user = User.objects.get(pk=pk)
        except User.DoesNotExist:
            return Response({"detail": "User not found."}, status=status.HTTP_404_NOT_FOUND)

        if "role" in request.data and hasattr(target_user, "role"):
            new_role = str(request.data["role"]).upper()
            target_user.role = new_role
            if new_role == "ADMIN":
                target_user.is_staff = True
        if "is_active" in request.data:
            target_user.is_active = bool(request.data["is_active"])
        target_user.save()

        return Response(
            {
                "id": target_user.id,
                "username": target_user.username,
                "email": target_user.email,
                "role": getattr(target_user, "role", "EMPLOYEE"),
                "is_active": target_user.is_active,
            },
            status=status.HTTP_200_OK,
        )


def _build_report_rows(report_type, user):
    is_staff = str(getattr(user, "role", "")).upper() in ["ADMIN", "MANAGER"] or getattr(
        user, "is_staff", False
    )
    if report_type == "leaves":
        qs = (
            LeaveRequest.objects.select_related("employee", "reviewed_by")
            if is_staff
            else LeaveRequest.objects.select_related("employee", "reviewed_by").filter(
                employee=user
            )
        )
        headers = [
            "ID",
            "Employee",
            "Leave Type",
            "Start Date",
            "End Date",
            "Status",
            "Reason",
        ]
        rows = [
            [
                lv.id,
                lv.employee.username,
                lv.leave_type,
                str(lv.start_date),
                str(lv.end_date),
                lv.status,
                lv.reason,
            ]
            for lv in qs
        ]
        return headers, rows

    qs = (
        AttendanceRecord.objects.select_related("employee")
        if is_staff
        else AttendanceRecord.objects.select_related("employee").filter(employee=user)
    )
    headers = [
        "ID",
        "Employee",
        "Date",
        "Work Mode",
        "Status",
        "Total Hours",
        "Check-In Note",
        "Check-Out Note",
    ]
    rows = [
        [
            rec.id,
            rec.employee.username,
            str(rec.date),
            rec.work_mode,
            rec.status,
            float(rec.total_hours or 0),
            rec.check_in_note,
            rec.check_out_note,
        ]
        for rec in qs
    ]
    return headers, rows


class _IgnoreFormatQueryNegotiation(BaseContentNegotiation):
    def select_renderer(self, request, renderers, format_suffix=None):
        renderer = renderers[0] if renderers else JSONRenderer()
        media_type = getattr(renderer, "media_type", "application/json")
        return (renderer, media_type)


class ReportExportView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    content_negotiation_class = _IgnoreFormatQueryNegotiation

    def get(self, request):
        report_type = (request.query_params.get("type") or "attendance").lower()
        fmt = (request.query_params.get("format") or "csv").lower()
        headers, rows = _build_report_rows(report_type, request.user)

        if fmt in ["xlsx", "excel"]:
            import openpyxl

            wb = openpyxl.Workbook()
            ws = wb.active
            ws.title = report_type.capitalize()[:30]
            ws.append(headers)
            for r in rows:
                ws.append(r)
            buf = io.BytesIO()
            wb.save(buf)
            buf.seek(0)
            resp = HttpResponse(
                buf.getvalue(),
                content_type=(
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                ),
            )
            resp["Content-Disposition"] = (
                f'attachment; filename="{report_type}_report.xlsx"'
            )
            return resp

        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(headers)
        writer.writerows(rows)
        resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = f'attachment; filename="{report_type}_report.csv"'
        return resp
