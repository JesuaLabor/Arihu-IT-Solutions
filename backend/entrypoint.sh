#!/bin/sh
set -e
python manage.py migrate --noinput
python manage.py createcachetable
python manage.py seed_availability
exec gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 2 --worker-class gthread --threads 8
