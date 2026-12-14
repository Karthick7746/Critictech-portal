from django.conf import settings
from django.db import models
from django.utils import timezone


class AttendanceRecord(models.Model):
    class Status(models.TextChoices):
        PRESENT = 'PRESENT', 'Present'
        LATE = 'LATE', 'Late'
        HALF_DAY = 'HALF_DAY', 'Half Day'
        ON_LEAVE = 'ON_LEAVE', 'On Leave'
        ABSENT = 'ABSENT', 'Absent'

    class WorkMode(models.TextChoices):
        OFFICE = 'OFFICE', 'Office'
        WFH = 'WFH', 'Work From Home'
        FIELD = 'FIELD', 'Field / Client Visit'

    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='attendance_records',
    )
    date = models.DateField(default=timezone.localdate)
    check_in = models.DateTimeField(null=True, blank=True)
    check_out = models.DateTimeField(null=True, blank=True)
    work_mode = models.CharField(
        max_length=15,
        choices=WorkMode.choices,
        default=WorkMode.OFFICE,
    )
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.PRESENT,
    )
    check_in_note = models.CharField(max_length=255, blank=True)
    check_out_note = models.CharField(max_length=255, blank=True)
    total_hours = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)

    class Meta:
        unique_together = ('employee', 'date')
        ordering = ['-date', '-check_in']

    def save(self, *args, **kwargs):
        if self.check_in and self.check_out and self.check_out > self.check_in:
            diff = self.check_out - self.check_in
            self.total_hours = round(diff.total_seconds() / 3600, 2)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.employee.username} - {self.date} ({self.status})"


class AvailabilityStatus(models.Model):
    class State(models.TextChoices):
        AVAILABLE = 'AVAILABLE', 'Available'
        IN_MEETING = 'IN_MEETING', 'In Meeting'
        DEEP_WORK = 'DEEP_WORK', 'Deep Work / Focus'
        BREAK = 'BREAK', 'On Break'
        OFFLINE = 'OFFLINE', 'Offline'

    class AvailabilityType(models.TextChoices):
        FULL_DAY = 'FULL_DAY', 'Available for Full Day'
        HALF_DAY = 'HALF_DAY', 'Available for Half Day'
        REMOTE = 'REMOTE', 'Working Remotely'
        NOT_AVAILABLE = 'NOT_AVAILABLE', 'Not Available'
        ON_LEAVE = 'ON_LEAVE', 'On Leave'

    employee = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='availability',
    )
    date = models.DateField(default=timezone.localdate)
    availability_type = models.CharField(
        max_length=20,
        choices=AvailabilityType.choices,
        default=AvailabilityType.FULL_DAY,
    )
    expected_hours = models.DecimalField(max_digits=4, decimal_places=2, default=8.00)
    time_slot = models.CharField(max_length=80, blank=True, default="09:30 AM - 06:30 PM")
    state = models.CharField(
        max_length=20,
        choices=State.choices,
        default=State.AVAILABLE,
    )
    status_message = models.CharField(max_length=140, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.employee.username}: {self.availability_type} ({self.date})"


class LeaveRequest(models.Model):
    class LeaveType(models.TextChoices):
        CASUAL = 'CASUAL', 'Casual Leave'
        SICK = 'SICK', 'Sick Leave'
        EARNED = 'EARNED', 'Earned / Privilege Leave'
        UNPAID = 'UNPAID', 'Loss of Pay'

    class ApprovalStatus(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'

    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='leave_requests',
    )
    leave_type = models.CharField(max_length=15, choices=LeaveType.choices)
    start_date = models.DateField()
    end_date = models.DateField()
    reason = models.TextField()
    status = models.CharField(
        max_length=15,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.PENDING,
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_leaves',
    )
    reviewer_comment = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.employee.username} ({self.leave_type}: {self.start_date} to {self.end_date})"


class AttendanceCorrectionRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'

    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='attendance_corrections',
    )
    attendance_record = models.ForeignKey(
        AttendanceRecord,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='correction_requests',
    )
    date = models.DateField(default=timezone.localdate)
    requested_check_in = models.DateTimeField(null=True, blank=True)
    requested_check_out = models.DateTimeField(null=True, blank=True)
    requested_status = models.CharField(
        max_length=15,
        choices=AttendanceRecord.Status.choices,
        default=AttendanceRecord.Status.PRESENT,
    )
    reason = models.TextField()
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.PENDING,
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_attendance_corrections',
    )
    reviewer_comment = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Correction {self.employee.username} ({self.date}) - {self.status}"