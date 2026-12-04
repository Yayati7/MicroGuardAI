from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api import errors, routes
from app.container import Container, build_container, start_background_ingest

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


def create_app(container: Container | None = None, *, start_ingest: bool = True) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        c = container or build_container()
        app.state.container = c
        if not c.settings.internal_token:
            logging.getLogger("genai").warning("GENAI_INTERNAL_TOKEN is not set: service-to-service auth disabled (dev only)")
        if start_ingest:
            start_background_ingest(c)
        yield

    app = FastAPI(title="MicroGuard GenAI Service", version="2.0.0", lifespan=lifespan,
                  docs_url=None, redoc_url=None)  # no public swagger on an internal service
    errors.install(app)
    app.include_router(routes.public)
    app.include_router(routes.secured)
    return app


app = create_app()
