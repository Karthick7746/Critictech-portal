from rest_framework import serializers
from .models import Project, Task, DailyWorkLog


class ProjectSerializer(serializers.ModelSerializer):
    lead_username = serializers.CharField(source='lead.username', read_only=True)

    class Meta:
        model = Project
        fields = [
            'id',
            'name',
            'code',
            'description',
            'status',
            'lead',
            'lead_username',
            'members',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class TaskSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source='project.name', read_only=True)
    assigned_to_username = serializers.CharField(
        source='assigned_to.username', read_only=True
    )
    assigned_by_username = serializers.CharField(
        source='assigned_by.username', read_only=True
    )

    class Meta:
        model = Task
        fields = [
            'id',
            'project',
            'project_name',
            'title',
            'description',
            'assigned_to',
            'assigned_to_username',
            'assigned_by',
            'assigned_by_username',
            'status',
            'priority',
            'due_date',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'assigned_by', 'created_at', 'updated_at']


class TaskStatusUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Task
        fields = ['status', 'priority', 'due_date', 'assigned_to']


class DailyWorkLogSerializer(serializers.ModelSerializer):
    employee_username = serializers.CharField(
        source='employee.username', read_only=True
    )
    task_title = serializers.CharField(source='task.title', read_only=True)

    class Meta:
        model = DailyWorkLog
        fields = [
            'id',
            'employee',
            'employee_username',
            'task',
            'task_title',
            'date',
            'hours_spent',
            'summary',
            'blockers',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'employee', 'created_at', 'updated_at']


WorkLogSerializer = DailyWorkLogSerializer