
from django.contrib.auth import get_user_model
from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .permissions import IsAdmin
from .serializers import CriticTechTokenObtainPairSerializer, UserProfileSerializer

User = get_user_model()


class LoginView(TokenObtainPairView):
    serializer_class = CriticTechTokenObtainPairSerializer


class RefreshTokenView(TokenRefreshView):
    pass


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserProfileSerializer(request.user)
        return Response(serializer.data)


class UserListCreateView(generics.ListCreateAPIView):
    queryset = User.objects.all().order_by("id")
    serializer_class = UserProfileSerializer
    permission_classes = [IsAdmin]
