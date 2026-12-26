import hashlib
import hmac
import time
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Request, status

from app.core.config import Settings, get_settings


def build_signature_payload(timestamp: int, method: str, path: str) -> str:
    """Construct the canonical string signed by both Express and FastAPI."""
    return f"{timestamp}.{method.upper()}.{path}"


def compute_hmac_signature(secret: str, timestamp: int, method: str, path: str) -> str:
    """Compute a hex-encoded HMAC-SHA256 signature for an internal request."""
    payload = build_signature_payload(timestamp, method, path)
    return hmac.new(
        secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


async def verify_internal_request(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    x_internal_signature: Annotated[
        str | None, Header(alias="X-Internal-Signature")
    ] = None,
    x_timestamp: Annotated[str | None, Header(alias="X-Timestamp")] = None,
) -> None:
    """Reject requests lacking a fresh, valid HMAC-SHA256 internal signature."""
    if not settings.internal_secret:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal authentication secret is not configured.",
        )

    if not x_internal_signature or not x_timestamp:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing internal authentication headers.",
        )

    try:
        timestamp = int(x_timestamp)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid X-Timestamp header.",
        ) from exc

    if abs(time.time() - timestamp) > settings.signature_ttl_seconds:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Expired internal request signature.",
        )

    expected_signature = compute_hmac_signature(
        secret=settings.internal_secret,
        timestamp=timestamp,
        method=request.method,
        path=request.url.path,
    )

    if not hmac.compare_digest(expected_signature, x_internal_signature.strip().lower()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal request signature.",
        )
