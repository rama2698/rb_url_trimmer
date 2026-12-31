FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Required for pytailwindcss to download the Tailwind binary during build
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Build & minify Tailwind CSS using django-tailwind + pytailwindcss
RUN python manage.py tailwind build

# Collect static files (safe fallback if SECRET_KEY isn't set during build)
RUN python manage.py collectstatic --noinput || true

CMD ["gunicorn", "rb_url_shortener.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3"]