FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1
RUN pip install --no-cache-dir uv
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock* ./
RUN uv sync --no-dev --no-install-project
COPY backend/ ./
COPY db/ /db/
RUN uv sync --no-dev
# One image, three services. WG_ROLE picks what runs: api (default), worker or mcp.
CMD ["sh", "-c", "case \"${WG_ROLE:-api}\" in worker) exec uv run python -m warmgraph.worker ;; mcp) exec uv run python -m warmgraph.mcp_server --http ;; *) uv run python scripts/migrate.py && exec uv run uvicorn warmgraph.api.main:app --host 0.0.0.0 --port ${PORT:-8000} ;; esac"]
