import pytest
from django.core.management import call_command

from bookings.models import AvailabilityRule

pytestmark = pytest.mark.django_db


def test_seed_twice_gives_five_rules():
    call_command("seed_availability")
    call_command("seed_availability")
    assert sorted(AvailabilityRule.objects.values_list("weekday", flat=True)) == [0, 1, 2, 3, 4]
    rule = AvailabilityRule.objects.first()
    assert (rule.start_time.hour, rule.end_time.hour) == (9, 17)


def test_deleted_rule_not_recreated_while_others_exist():
    call_command("seed_availability")
    AvailabilityRule.objects.get(weekday=2).delete()
    call_command("seed_availability")
    assert AvailabilityRule.objects.count() == 4
