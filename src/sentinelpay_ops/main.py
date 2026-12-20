"""FastAPI application entrypoint for SentinelPay Ops with CORS and SPA static serving."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from sentinelpay_ops.agents.orchestrator import get_orchestrator
from sentinelpay_ops.api.routes import router as api_router
from sentinelpay_ops.observability import configure_structured_logging, get_logger

configure_structured_logging()
logger = get_logger(__name__)


def _resolve_frontend_dist() -> Path:
    repo_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if repo_dist.exists():
        return repo_dist
    cwd_dist = Path.cwd() / "frontend" / "dist"
    return cwd_dist


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize orchestrator resources cleanly on startup."""
    orchestrator = get_orchestrator()
    orchestrator.ensure_initialized()
    logger.info("sentinelpay_ops_app_started")
    try:
        yield
    finally:
        await orchestrator.shutdown()
        logger.info("sentinelpay_ops_app_stopped")


def create_app() -> FastAPI:
    """Construct and configure the SentinelPay Ops FastAPI application."""
    application = FastAPI(
        title="SentinelPay Ops",
        version="0.1.0",
        description=(
            "ADK-powered Financial Services payment rail anomaly triage, sanctions "
            "screening, and HITL-gated settlement protection agent for Apex Meridian Payments Bank."
        ),
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(api_router)

    frontend_dist = _resolve_frontend_dist()
    if frontend_dist.is_dir():
        assets_dir = frontend_dist / "assets"
        if assets_dir.is_dir():
            application.mount(
                "/assets",
                StaticFiles(directory=str(assets_dir)),
                name="frontend-assets",
            )

        dist_root = frontend_dist.resolve()
        index_html = dist_root / "index.html"

        @application.get("/{full_path:path}", include_in_schema=False)
        async def serve_spa(full_path: str) -> FileResponse:
            if full_path.startswith("api/") or full_path == "api":
                raise HTTPException(status_code=404, detail="API route not found.")

            if full_path:
                candidate = (dist_root / full_path).resolve()
                if candidate.is_relative_to(dist_root) and candidate.is_file():
                    return FileResponse(candidate)

            if index_html.is_file():
                return FileResponse(index_html)
            raise HTTPException(status_code=404, detail="Frontend bundle not found.")

    return application


app = create_app()
