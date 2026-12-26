from fastapi import APIRouter, Depends

from app.api.routes.health import router as health_router
from app.core.security import verify_internal_request

# Every route mounted under `api_router` (including /health_check) requires a valid internal HMAC signature.
api_router = APIRouter(dependencies=[Depends(verify_internal_request)])
api_router.include_router(health_router)
