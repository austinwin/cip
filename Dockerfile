FROM node:24-bookworm-slim AS client
WORKDIR /src
COPY package*.json ./
RUN npm ci
COPY web web
COPY tsconfig.json index.html pdf-anchor.mjs ./
RUN npm run build

FROM python:3.13-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr curl && rm -rf /var/lib/apt/lists/* && useradd --create-home review
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Build from private checkouts too. Only the runtime needs to read these files.
COPY --chmod=0644 *.py schema.sql start.sh ./
COPY --chmod=0644 bootstrap.pub bootstrap.sig ./
COPY --chmod=0644 migrations/*.sql migrations/
COPY --from=client /src/dist dist
USER review
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD curl -fsS http://localhost:${PORT:-8000}/health || exit 1
CMD ["bash","start.sh"]
