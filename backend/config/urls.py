from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path

from bookings.views import BookingView, SlotsView
from chat.views import ChatView
from leads.views import InquiryView
from projects.views import ProjectsView

admin.site.site_header = admin.site.site_title = "Arihu IT Solutions"
admin.site.index_title = "Admin portal"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/inquiries/", InquiryView.as_view()),
    path("api/slots/", SlotsView.as_view()),
    path("api/bookings/", BookingView.as_view()),
    path("api/chat/", ChatView.as_view()),
    path("api/projects/", ProjectsView.as_view()),
]
# Only active with DEBUG; in Docker, nginx serves /media/.
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
