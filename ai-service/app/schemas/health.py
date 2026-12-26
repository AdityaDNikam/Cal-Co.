from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class HealthCheckInput(BaseModel):
    """Input format (query parameters) accepted by `/health_check`."""

    caller: str | None = Field(
        default=None,
        min_length=1,
        max_length=50,
        description="Optional identifier of the caller (e.g., 'calco-server').",
        examples=["calco-server"],
    )
    include_details: bool = Field(
        default=False,
        description="Include runtime environment and UTC timestamp when true.",
    )


class HealthCheckOutput(BaseModel):
    """Output format returned by `/health_check`."""

    status: Literal["ok", "degraded"] = Field(
        default="ok",
        description="Service health status ('ok' when all dependencies respond, 'degraded' otherwise).",
    )
    postgres: Literal["ok", "error"] = Field(
        description="PostgreSQL connection pool check status.",
    )
    qdrant: Literal["ok", "error"] = Field(
        description="Qdrant vector database check status.",
    )
    service: str = Field(
        description="Service display name.",
        examples=["CalCo AI Service"],
    )
    version: str = Field(
        description="Current service version.",
        examples=["0.1.0"],
    )
    caller: str | None = Field(
        default=None,
        description="Echoed caller identifier if supplied.",
    )
    environment: str | None = Field(
        default=None,
        description="Runtime environment (only set when include_details=true).",
    )
    timestamp: datetime | None = Field(
        default=None,
        description="UTC timestamp of the check (only set when include_details=true).",
    )
