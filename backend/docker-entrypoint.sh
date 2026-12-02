#!/bin/sh
set -eu

if [ "${SEED_DEMO:-false}" = "true" ]; then
    python -m app.seed
fi

exec python -m uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
