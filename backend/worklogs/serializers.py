from rest_framework import serializers
from .models import (
    AttendanceCorrectionRequest,
    AttendanceRecord,
    AvailabilityStatus,
    LeaveRequest,
)


class AttendanceRecordSerializer(serializers.ModelSerializer):
    employee_username = serializers.CharField(
        source="employee.username", read_only=True
    )

    class Meta:
        model = AttendanceRecord
        fields = [
            "id",
            "employee",
            "employee_username",
            "date",
            "check_in",
            "check_out",
            "work_mode",
            "status",
            "check_in_note",
            "check_out_note",
            "total_hours",
        ]
        read_only_fields = ["id", "employee", "total_hours"]


class CheckInSerializer(serializers.Serializer):
    work_mode = serializers.ChoiceField(
        choices=AttendanceRecord.WorkMode.choices,
        default=AttendanceRecord.WorkMode.OFFICE,
    )
    check_in_note = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )


class CheckOutSerializer(serializers.Serializer):
    check_out_note = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )


class AttendanceCorrectionRequestSerializer(serializers.ModelSerializer):
    employee_username = serializers.CharField(
        source="employee.username", read_only=True
    )
    reviewed_by_username = serializers.CharField(
        source="reviewed_by.username", read_only=True
    )

    class Meta:
        model = AttendanceCorrectionRequest
        fields = [
            "id",
            "employee",
            "employee_username",
            "attendance_record",
            "date",
            "requested_check_in",
            "requested_check_out",
            "requested_status",
            "reason",
            "status",
            "reviewed_by",
            "reviewed_by_username",
            "reviewer_comment",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "employee",
            "status",
            "reviewed_by",
            "reviewer_comment",
            "created_at",
            "updated_at",
        ]


class AttendanceCorrectionReviewSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[
            AttendanceCorrectionRequest.Status.APPROVED,
            AttendanceCorrectionRequest.Status.REJECTED,
        ]
    )
    reviewer_comment = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )


class AvailabilityStatusSerializer(serializers.ModelSerializer):
    employee_username = serializers.CharField(
        source="employee.username", read_only=True
    )

    class Meta:
        model = AvailabilityStatus
        fields = [
            "id",
            "employee",
            "employee_username",
            "date",
            "availability_type",
            "expected_hours",
            "time_slot",
            "state",
            "status_message",
            "updated_at",
        ]
        read_only_fields = ["id", "employee", "updated_at"]


class LeaveRequestSerializer(serializers.ModelSerializer):
    employee_username = serializers.CharField(
        source="employee.username", read_only=True
    )
    reviewed_by_username = serializers.CharField(
        source="reviewed_by.username", read_only=True
    )

    class Meta:
        model = LeaveRequest
        fields = [
            "id",
            "employee",
            "employee_username",
            "leave_type",
            "start_date",
            "end_date",
            "reason",
            "status",
            "reviewed_by",
            "reviewed_by_username",
            "reviewer_comment",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "employee",
            "status",
            "reviewed_by",
            "reviewer_comment",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        start_date = attrs.get("start_date")
        end_date = attrs.get("end_date")
        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": "End date cannot be earlier than start date."}
            )
        return attrs


class LeaveReviewSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[
            LeaveRequest.ApprovalStatus.APPROVED,
            LeaveRequest.ApprovalStatus.REJECTED,
        ]
    )
    reviewer_comment = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )