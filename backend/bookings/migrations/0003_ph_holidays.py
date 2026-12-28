from datetime import date

from django.db import migrations

# The non-working days of Proclamations No. 1006 (2026) and No. 1427 (2027).
# Eid'l Fitr and Eid'l Adha are proclaimed later in the year: staff add them in the admin.
HOLIDAYS = [
    (date(2026, 12, 30), "Rizal Day"),
    (date(2026, 12, 31), "Last day of the year"),
    (date(2027, 1, 1), "New Year's Day"),
    (date(2027, 2, 6), "Chinese New Year"),
    (date(2027, 3, 25), "Maundy Thursday"),
    (date(2027, 3, 26), "Good Friday"),
    (date(2027, 3, 27), "Black Saturday"),
    (date(2027, 4, 9), "Araw ng Kagitingan"),
    (date(2027, 5, 1), "Labor Day"),
    (date(2027, 6, 12), "Independence Day"),
    (date(2027, 8, 21), "Ninoy Aquino Day"),
    (date(2027, 8, 30), "National Heroes Day"),
    (date(2027, 11, 1), "All Saints' Day"),
    (date(2027, 11, 2), "All Souls' Day"),
    (date(2027, 11, 30), "Bonifacio Day"),
    (date(2027, 12, 8), "Feast of the Immaculate Conception"),
    (date(2027, 12, 24), "Christmas Eve"),
    (date(2027, 12, 25), "Christmas Day"),
    (date(2027, 12, 30), "Rizal Day"),
    (date(2027, 12, 31), "Last day of the year"),
]


def add_holidays(apps, schema_editor):
    # Here and not in the start-up command: it runs once, so a day staff delete stays deleted.
    ClosedDay = apps.get_model("bookings", "ClosedDay")
    ClosedDay.objects.bulk_create(
        [ClosedDay(date=day, reason=reason) for day, reason in HOLIDAYS], ignore_conflicts=True
    )


class Migration(migrations.Migration):
    dependencies = [("bookings", "0002_closed_day_and_meeting")]

    operations = [migrations.RunPython(add_holidays, migrations.RunPython.noop)]
