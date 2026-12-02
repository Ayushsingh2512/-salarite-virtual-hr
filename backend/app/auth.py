from datetime import UTC, datetime, timedelta
from secrets import token_urlsafe
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request
from fastapi.security import APIKeyCookie

from app.core.config import Settings
from app.db import ReadDB
from app.models import Role, User

COOKIE = "salarite_session"
ISSUER = "salarite-virtual-hr"
AUDIENCE = "salarite-api"
ALGORITHM = "HS256"
cookie_auth = APIKeyCookie(name=COOKIE, auto_error=False)
password_hasher = PasswordHasher()
dummy_hash = password_hasher.hash(token_urlsafe())


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return password_hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def get_settings(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


AppSettings = Annotated[Settings, Depends(get_settings)]


def signing_key(settings: Settings) -> str:
    if settings.jwt_secret is None:
        raise HTTPException(503, "Authentication is not configured")
    return settings.jwt_secret.get_secret_value()


def issue_token(user_id: int, settings: Settings) -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "sub": str(user_id),
            "iss": ISSUER,
            "aud": AUDIENCE,
            "iat": now,
            "exp": now + timedelta(minutes=settings.jwt_ttl_minutes),
        },
        signing_key(settings),
        algorithm=ALGORITHM,
    )


def require_origin(
    request: Request, settings: Settings, *, allow_missing: bool = False
) -> None:
    origin = request.headers.get("origin")
    if origin is None and allow_missing:
        return
    if origin not in {settings.frontend_origin, settings.api_origin}:
        raise HTTPException(403, "Request origin is not allowed")


def current_user(
    request: Request,
    settings: AppSettings,
    db: ReadDB,
    token: Annotated[str | None, Depends(cookie_auth)],
) -> User:
    if not token:
        raise HTTPException(401, "Authentication required")
    try:
        claims = jwt.decode(
            token,
            signing_key(settings),
            algorithms=[ALGORITHM],
            issuer=ISSUER,
            audience=AUDIENCE,
            options={"require": ["sub", "iss", "aud", "iat", "exp"]},
        )
        subject = claims["sub"]
        if (
            not isinstance(subject, str)
            or not subject.isascii()
            or not subject.isdecimal()
        ):
            raise ValueError("Invalid subject")
        user_id = int(subject)
        if not 0 < user_id <= 2**63 - 1:
            raise ValueError("Invalid subject")
    except (jwt.InvalidTokenError, ValueError) as error:
        raise HTTPException(401, "Invalid or expired session") from error
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(401, "Invalid or expired session")
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        require_origin(request, settings)
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def require_employer(user: CurrentUser) -> User:
    if user.role is not Role.EMPLOYER:
        raise HTTPException(403, "Employer access required")
    return user


def require_virtual_hr(user: CurrentUser) -> User:
    if user.role is not Role.VIRTUAL_HR:
        raise HTTPException(403, "Virtual HR access required")
    return user


Employer = Annotated[User, Depends(require_employer)]
VirtualHR = Annotated[User, Depends(require_virtual_hr)]
