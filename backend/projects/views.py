from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import DailyWorkLog, Project, Task
from .permissions import IsAdminOrManager
from .serializers import (
    DailyWorkLogSerializer,
    ProjectSerializer,
    TaskSerializer,
    TaskStatusUpdateSerializer,
)


class ProjectListCreateView(generics.ListCreateAPIView):
    serializer_class = ProjectSerializer

    def get_permissions(self):
        if self.request.method == "POST":
            return [permissions.IsAuthenticated(), IsAdminOrManager()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        qs = Project.objects.select_related("lead").prefetch_related("members")
        if getattr(user, "role", None) in ["ADMIN", "MANAGER"]:
            return qs
        return qs.filter(Q(lead=user) | Q(members=user)).distinct()


class ProjectDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ProjectSerializer
    queryset = Project.objects.select_related("lead").prefetch_related("members")

    def get_permissions(self):
        if self.request.method in ["PUT", "PATCH", "DELETE"]:
            return [permissions.IsAuthenticated(), IsAdminOrManager()]
        return [permissions.IsAuthenticated()]


class TaskListCreateView(generics.ListCreateAPIView):
    serializer_class = TaskSerializer

    def get_permissions(self):
        if self.request.method == "POST":
            return [permissions.IsAuthenticated(), IsAdminOrManager()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        qs = Task.objects.select_related("project", "assigned_to", "assigned_by")
        if getattr(user, "role", None) in ["ADMIN", "MANAGER"]:
            return qs
        return qs.filter(assigned_to=user)

    def perform_create(self, serializer):
        serializer.save(assigned_by=self.request.user)


class TaskDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TaskSerializer
    queryset = Task.objects.select_related("project", "assigned_to", "assigned_by")

    def get_permissions(self):
        if self.request.method in ["PUT", "DELETE"]:
            return [permissions.IsAuthenticated(), IsAdminOrManager()]
        return [permissions.IsAuthenticated()]

    def patch(self, request, *args, **kwargs):
        task = self.get_object()
        user = request.user
        is_staff_role = getattr(user, "role", None) in ["ADMIN", "MANAGER"]
        if not is_staff_role and task.assigned_to != user:
            return Response(
                {"detail": "You can only update your own assigned tasks."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not is_staff_role and set(request.data.keys()) - {"status"}:
            return Response(
                {"detail": "Employees can only update task status."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return self.partial_update(request, *args, **kwargs)


class TaskStatusUpdateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        try:
            task = Task.objects.select_related("project", "assigned_to", "assigned_by").get(pk=pk)
        except Task.DoesNotExist:
            return Response(
                {"detail": "Task not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        user = request.user
        is_staff_role = getattr(user, "role", None) in ["ADMIN", "MANAGER"]
        if not is_staff_role and task.assigned_to != user:
            return Response(
                {"detail": "You can only update your own assigned tasks."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = TaskStatusUpdateSerializer(task, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(TaskSerializer(task).data, status=status.HTTP_200_OK)


class DailyWorkLogListCreateView(generics.ListCreateAPIView):
    serializer_class = DailyWorkLogSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = DailyWorkLog.objects.select_related("employee", "task")
        if getattr(user, "role", None) in ["ADMIN", "MANAGER"]:
            return qs
        return qs.filter(employee=user)

    def perform_create(self, serializer):
        serializer.save(employee=self.request.user)
