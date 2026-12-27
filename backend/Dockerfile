FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
# Settings import with zero env vars, so no secrets are needed at build time.
RUN python manage.py collectstatic --noinput \
    && chmod +x entrypoint.sh \
    && useradd --system --no-create-home app \
    && mkdir media \
    && chown app media
USER app

EXPOSE 8000
ENTRYPOINT ["./entrypoint.sh"]
