from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response, status

from app.core.config import Settings, get_settings
from app.schemas.health import HealthCheckInput, HealthCheckOutput

router = APIRouter(tags=["Health"])


@router.get(
    "/health_check",
    response_model=HealthCheckOutput,
    summary="Health check",
)
async def health_check(
    request: Request,
    response: Response,
    params: Annotated[HealthCheckInput, Query()],
    settings: Annotated[Settings, Depends(get_settings)],
) -> HealthCheckOutput:
    """Verify the service, Postgres pool, and Qdrant client are healthy."""
    postgres_ok = False
    qdrant_ok = False

    try:
        async with request.app.state.pg_pool.connection() as conn:
            await conn.execute("SELECT 1")
        postgres_ok = True
    except Exception:
        postgres_ok = False

    try:
        await request.app.state.qdrant_client.get_collections()
        qdrant_ok = True
    except Exception:
        qdrant_ok = False

    all_healthy = postgres_ok and qdrant_ok
    if not all_healthy:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return HealthCheckOutput(
        status="ok" if all_healthy else "degraded",
        postgres="ok" if postgres_ok else "error",
        qdrant="ok" if qdrant_ok else "error",
        service=settings.app_name,
        version=settings.app_version,
        caller=params.caller,
        environment=settings.environment if params.include_details else None,
        timestamp=datetime.now(timezone.utc) if params.include_details else None,
    )
