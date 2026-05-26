FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential libffi-dev libssl-dev curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir uv

COPY pyproject.toml ./
RUN uv pip install --system .

COPY agent ./agent

ENV PYTHONUNBUFFERED=1 LOG_LEVEL=INFO

ENTRYPOINT ["python", "-m", "agent"]
CMD ["start"]
