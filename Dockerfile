# One service: the backend also serves the built website, so there is one public link.
FROM node:22-slim AS website
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=website /app/dist /app/frontend/dist
RUN useradd --no-create-home app
USER app
ENV HOST=0.0.0.0 PORT=8000 PYTHONUNBUFFERED=1
CMD ["python", "-m", "clarify"]
