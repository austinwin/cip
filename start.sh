#!/bin/bash
set -eu
for i in {1..40}; do
  if python core.py; then break; fi
  sleep 3
done
if [[ "${WEB_ONLY:-}" = 1 ]]; then exec uvicorn main:app --host 0.0.0.0 --port "${PORT:-8000}"; fi
python worker.py &
worker=$!
uvicorn main:app --host 0.0.0.0 --port "${PORT:-8000}" &
web=$!
trap 'kill "$web" "$worker" 2>/dev/null || true' EXIT
wait -n
