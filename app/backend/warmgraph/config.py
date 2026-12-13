"""Settings, read from the environment (or backend/.env)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="WG_", extra="ignore")

    env: str = "dev"                       # dev | prod
    # App role (row-level security applies). Owner URL is used only for signup and migrations.
    database_url: str = "postgresql://warmgraph_app:warmgraph_app@localhost:5432/warmgraph"
    owner_database_url: str = "postgresql://localhost:5432/warmgraph"

    jwt_secret: str = "dev-only-change-me-warmgraph-local-secret"
    internal_secret: str = "dev-internal-change-me"   # shared by the web server when exchanging a login
    fernet_key: str = ""                              # 32-byte urlsafe base64; generated in dev if empty
    cors_origins: str = "http://localhost:3000"
    web_url: str = "http://localhost:3000"

    # Platform model keys (BYOK keys live per workspace in integrations.connections)
    anthropic_api_key: str = ""
    cerebras_api_key: str = ""
    groq_api_key: str = ""
    openrouter_api_key: str = ""
    ollama_url: str = ""                  # e.g. http://localhost:11434 for free local open models

    # Optional data/connector keys
    youtube_api_key: str = ""
    github_token: str = ""
    composio_api_key: str = ""
    google_client_id: str = ""
    google_client_secret: str = ""
    slack_bot_token: str = ""

    user_agent: str = "Warmgraph/0.1 (+https://warmgraph.app)"


DEV_DEFAULTS = {"jwt_secret": "dev-only-change-me-warmgraph-local-secret", "internal_secret": "dev-internal-change-me"}


@lru_cache
def settings() -> Settings:
    s = Settings()
    if s.env != "dev":
        weak = [k for k, v in DEV_DEFAULTS.items() if getattr(s, k) == v or len(getattr(s, k)) < 32]
        if weak or not s.fernet_key:
            raise RuntimeError(f"Set strong production secrets: {', '.join(weak + ([] if s.fernet_key else ['fernet_key']))}")
    return s
