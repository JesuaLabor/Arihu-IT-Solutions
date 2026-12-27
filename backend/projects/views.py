from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Project


class ProjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = [
            "id",
            "title",
            "service",
            "summary",
            "image",
            "image_alt",
            "client",
            "year",
            "link",
        ]


class ProjectsView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request) -> Response:
        # No request in the serializer context, so the image stays a relative path.
        return Response(ProjectSerializer(Project.objects.filter(published=True), many=True).data)
