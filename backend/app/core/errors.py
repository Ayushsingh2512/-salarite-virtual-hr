import logging
import sqlite3

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DBAPIError

logger = logging.getLogger(__name__)


async def validation_error(_: Request, error: Exception) -> JSONResponse:
    if not isinstance(error, RequestValidationError):
        raise error
    issues = [
        {"loc": issue["loc"], "msg": issue["msg"], "type": issue["type"]}
        for issue in error.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": issues})


async def database_error(_: Request, error: Exception) -> JSONResponse:
    original = error.orig if isinstance(error, DBAPIError) else None
    sqlite_code = getattr(original, "sqlite_errorcode", 0) or 0
    if (sqlite_code & 255) in {sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED}:
        return JSONResponse(
            status_code=503,
            content={"detail": "Database temporarily busy"},
            headers={"Retry-After": "1"},
        )
    logger.error("Database operation failed (%s)", type(error).__name__)
    return JSONResponse(
        status_code=500, content={"detail": "Database operation failed"}
    )
