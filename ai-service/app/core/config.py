from functools import lru_cache
from urllib.parse import urlsplit

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables and `.env`."""

    app_name: str = "CalCo AI Service"
    app_version: str = "0.1.0"
    environment: str = "development"

    api_key: str | None = Field(default=None, alias="API_key")
    internal_secret: str | None = Field(default=None, alias="INTERNAL_SECRET")
    base_server: str = Field(default="http://localhost:8000", alias="BASE_SERVER")
    qdrant_url: str = Field(default="http://localhost:6333", alias="QDRANT_URL")
    CHECKPOINT_DB_URL: str = Field(default="", alias="CHECKPOINT_DB_URL")
    signature_ttl_seconds: int = 60

    @property
    def allowed_origins(self) -> list[str]:
        """Extract the normalized scheme://host[:port] origin from BASE_SERVER."""
        parsed = urlsplit(self.base_server.strip())
        if parsed.scheme and parsed.netloc:
            return [f"{parsed.scheme}://{parsed.netloc}"]
        return []

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance so `.env` is read once."""
    return Settings()
