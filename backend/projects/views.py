from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404, render
from django.views.decorators.http import require_safe
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .images import SHARE_SIZE, share_jpeg
from .models import Project


class ProjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = [
            "id",
            "slug",
            "title",
            "service",
            "summary",
            "image",
            "image_alt",
            "client",
            "year",
            "link",
        ]


class ProjectDetailSerializer(ProjectSerializer):
    class Meta(ProjectSerializer.Meta):
        fields = [*ProjectSerializer.Meta.fields, "problem", "solution", "result"]


class ProjectsView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request) -> Response:
        # No request in the serializer context, so the image stays a relative path.
        return Response(ProjectSerializer(Project.objects.filter(published=True), many=True).data)


class ProjectView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, slug: str) -> Response:
        project = get_object_or_404(Project, slug=slug, published=True)
        return Response(ProjectDetailSerializer(project).data)


# The two below are plain Django views: DRF would answer a crawler's Accept header with a 406.
@require_safe
def share_image(request, slug: str) -> HttpResponse:
    project = get_object_or_404(Project, slug=slug, published=True)
    try:
        with project.image.open("rb") as stored:
            data = share_jpeg(stored)
    except OSError as e:  # missing or unreadable file
        raise Http404 from e
    return HttpResponse(
        data, content_type="image/jpeg", headers={"Cache-Control": "public, max-age=86400"}
    )


@require_safe
def share_tags(request, slug: str) -> HttpResponse:
    """Link preview tags that nginx puts into the <head> of /projects/<slug>."""
    project = Project.objects.filter(slug=slug, published=True).first()
    if not project:
        return HttpResponse("")
    return render(
        request,
        "projects/share_tags.html",
        {
            "project": project,
            "description": " ".join(project.summary.split()),
            "url": request.build_absolute_uri(f"/projects/{project.slug}"),
            "image": request.build_absolute_uri(f"/api/projects/{project.slug}/share.jpg"),
            "width": SHARE_SIZE[0],
            "height": SHARE_SIZE[1],
        },
    )
