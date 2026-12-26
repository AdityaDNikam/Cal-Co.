import asyncio
import sys
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool
from qdrant_client import AsyncQdrantClient

from app.api.router import api_router
from app.core.config import get_settings

# Psycopg async does not support Windows ProactorEventLoop.
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    """Manage Postgres checkpoint pool, LangGraph saver, and Qdrant client lifecycle."""
    settings = get_settings()
    if not settings.CHECKPOINT_DB_URL:
        raise RuntimeError("CHECKPOINT_DB_URL must be configured in .env")

    # 1. Create the pool closed so we open it explicitly inside the async lifespan.
    pool = AsyncConnectionPool(
        conninfo=settings.CHECKPOINT_DB_URL,
        open=False,
        min_size=1,
        max_size=5,
        kwargs={"autocommit": True, "row_factory": dict_row},
    )

    # 2. Open the connection pool.
    await pool.open()

    # 3. Ensure the isolated `langgraph` schema exists.
    async with pool.connection() as conn:
        await conn.execute("CREATE SCHEMA IF NOT EXISTS langgraph")

    # 4. Initialize LangGraph's PostgreSQL checkpointer and create its tables.
    checkpointer = AsyncPostgresSaver(pool)
    await checkpointer.setup()

    # Initialize the async Qdrant client.
    qdrant_client = AsyncQdrantClient(url=settings.qdrant_url)

    # 5. Attach shared resources to `app.state` before serving requests.
    application.state.pg_pool = pool
    application.state.checkpointer = checkpointer
    application.state.qdrant_client = qdrant_client

    try:
        yield
    finally:
        # 6. Close resources cleanly on shutdown.
        await qdrant_client.close()
        await pool.close()


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    # Only allow the configured Express server origin if a browser ever sends preflight requests.
    # For local dev, run Uvicorn bound to 127.0.0.1 (`--host 127.0.0.1 --port 8001`).
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-Internal-Signature", "X-Timestamp"],
    )

    application.include_router(api_router)
    return application


app = create_app()
