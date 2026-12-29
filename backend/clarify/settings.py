from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", env_ignore_empty=True, extra="ignore")

    anthropic_api_key: SecretStr | None = None
    # Models from smallest to largest, separated by commas. The first is always tried first.
    claude_models: str = "claude-haiku-5-5,claude-sonnet-5-6,claude-opus-5-6"
    # A second AI call that can lower a label but never raise one.
    meaning_check: bool = True

    # Website addresses allowed to call the API, separated by commas.
    # Not needed when the backend serves the website itself.
    allowed_origins: str = ""

    ai_timeout_seconds: float = 90
    ai_calls_at_once: int = 6
    # Limits that protect the API bill.
    requests_per_10_minutes: int = 40
    ai_calls_per_day: int = 600
    # Header holding the visitor's address, set by the hosting provider's proxy.
    client_ip_header: str = ""
    # The commit that is running. Render and Railway set these by themselves.
    commit: str = Field("", validation_alias=AliasChoices("RENDER_GIT_COMMIT", "RAILWAY_GIT_COMMIT_SHA"))

    frontend_dist: Path = ROOT / "frontend" / "dist"


@lru_cache
def get_settings() -> Settings:
    return Settings()
