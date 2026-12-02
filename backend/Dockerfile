FROM python:3.14.10-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DATABASE_PATH=/app/data/salarite.sqlite3 \
    PORT=8000

WORKDIR /app
COPY requirements.lock .
RUN python -m pip install --no-cache-dir -r requirements.lock \
    && groupadd --gid 10001 salarite \
    && useradd --uid 10001 --gid 10001 --no-create-home salarite \
    && install -d -m 0750 -o salarite -g salarite /app/data

COPY app ./app
COPY --chmod=755 docker-entrypoint.sh ./docker-entrypoint.sh

USER 10001:10001
EXPOSE 8000
CMD ["./docker-entrypoint.sh"]
