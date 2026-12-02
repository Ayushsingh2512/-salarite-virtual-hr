from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import sessionmaker
from starlette.middleware.base import RequestResponseEndpoint

from app.api import auth, dashboard, health, interviews, recruitment, tasks
from app.core.config import Settings
from app.core.errors import database_error, validation_error
from app.db import initialize_schema, make_engine


def create_app(settings: Settings | None = None) -> FastAPI:
    config = settings if settings is not None else Settings()

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        engine = make_engine(config.sqlite_path)
        try:
            initialize_schema(engine)
            application.state.session_factory = sessionmaker(engine)
            yield
        finally:
            engine.dispose()

    application = FastAPI(title=config.app_name, lifespan=lifespan)
    application.state.settings = config
    application.add_exception_handler(RequestValidationError, validation_error)
    application.add_exception_handler(SQLAlchemyError, database_error)

    @application.middleware("http")
    async def disable_api_caching(
        request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        response = await call_next(request)
        if request.url.path.startswith("/api/v1/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    for module in (health, auth, tasks, interviews, dashboard, recruitment):
        application.include_router(module.router, prefix="/api/v1")
    return application


app = create_app()
