from django.urls import path
from .views import (
    ProjectListCreateView,
    ProjectDetailView,
    TaskListCreateView,
    TaskDetailView,
    TaskStatusUpdateView,
    DailyWorkLogListCreateView,
)

urlpatterns = [
    path('', ProjectListCreateView.as_view(), name='project_list_create'),
    path('<int:pk>/', ProjectDetailView.as_view(), name='project_detail'),
    path('tasks/', TaskListCreateView.as_view(), name='task_list_create'),
    path('tasks/<int:pk>/', TaskDetailView.as_view(), name='task_detail'),
    path('tasks/<int:pk>/status/', TaskStatusUpdateView.as_view(), name='task_status_update'),
    path('worklogs/', DailyWorkLogListCreateView.as_view(), name='worklog_list_create'),
]