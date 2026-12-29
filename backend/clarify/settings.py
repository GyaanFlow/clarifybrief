from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, SecretStr, model_validator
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
    requests_per_day: int = 200  # For each visitor, so that one person cannot use up the whole day for everybody.
    ai_calls_per_day: int = 600
    # Header holding the visitor's address, set by the hosting provider's proxy.
    # Railway is recognised, so it needs no setting there.
    client_ip_header: str = ""
    railway: str = Field("", validation_alias="RAILWAY_ENVIRONMENT_NAME")
    # The commit that is running. Render and Railway set these by themselves.
    commit: str = Field("", validation_alias=AliasChoices("RENDER_GIT_COMMIT", "RAILWAY_GIT_COMMIT_SHA"))

    frontend_dist: Path = ROOT / "frontend" / "dist"

    @model_validator(mode="after")
    def know_the_host(self):
        if self.railway and not self.client_ip_header:
            self.client_ip_header = "X-Real-IP"
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
