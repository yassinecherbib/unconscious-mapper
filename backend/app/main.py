"""
FastAPI application factory.
CORS middleware is registered BEFORE routers — order is critical.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.api import entries, graph, chat


def parse_frontend_origins(configured_origins: str) -> list[str]:
    """Parse an explicit comma-separated browser-origin allowlist."""
    return [
        origin.strip().rstrip("/")
        for origin in configured_origins.split(",")
        if origin.strip()
    ]


def create_app(frontend_url: str | None = None) -> FastAPI:
    """Build the API with strict, explicitly configured CORS origins."""
    application = FastAPI(
        title="Unconscious Mind Mapper API",
        version="0.1.0",
        description="Jungian symbol analysis and topology-based subconscious chat",
    )

    # CORS — must come before router registration. Never use wildcard origins
    # because browser credentials and the Supabase bearer token are involved.
    application.add_middleware(
        CORSMiddleware,
        allow_origins=parse_frontend_origins(frontend_url or settings.frontend_url),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get("/health", tags=["meta"])
    async def health_check():
        return {"status": "ok", "version": application.version}

    application.include_router(entries.router, prefix="/entries", tags=["entries"])
    application.include_router(graph.router, prefix="/graph", tags=["graph"])
    application.include_router(chat.router, prefix="/chat", tags=["chat"])
    return application


app = create_app()
