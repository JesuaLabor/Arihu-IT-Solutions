from django.contrib import admin
from django.urls import path

from bookings.views import BookingView, SlotsView
from chat.views import ChatView
from leads.views import InquiryView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/inquiries/", InquiryView.as_view()),
    path("api/slots/", SlotsView.as_view()),
    path("api/bookings/", BookingView.as_view()),
    path("api/chat/", ChatView.as_view()),
]
