from typing import Annotated

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import EmailStr, Field, SecretStr
from sqlalchemy import select

from app.auth import (
    COOKIE,
    AppSettings,
    CurrentUser,
    Employer,
    VirtualHR,
    dummy_hash,
    issue_token,
    require_origin,
    signing_key,
    verify_password,
)
from app.core.schemas import Input, Output, Page, PageQuery, paginate
from app.core.time import UTCTimestamp
from app.db import ReadDB
from app.models import Membership, Role, User

router = APIRouter(tags=["authentication"])


class LoginRequest(Input):
    email: EmailStr
    password: Annotated[SecretStr, Field(min_length=1, max_length=128)]


class AccountSummary(Output):
    id: int
    name: str
    email: EmailStr
    role: Role


class UserView(AccountSummary):
    created_at: UTCTimestamp


@router.post("/auth/login")
def login(
    data: LoginRequest,
    request: Request,
    response: Response,
    settings: AppSettings,
    db: ReadDB,
) -> UserView:
    require_origin(request, settings, allow_missing=True)
    signing_key(settings)
    user = db.scalar(select(User).where(User.email == data.email.casefold()))
    valid = verify_password(
        data.password.get_secret_value(), user.password_hash if user else dummy_hash
    )
    if user is None or not valid:
        raise HTTPException(401, "Invalid email or password")
    response.set_cookie(
        COOKIE,
        issue_token(user.id, settings),
        max_age=settings.jwt_ttl_minutes * 60,
        httponly=True,
        secure=settings.auth_cookie_secure,
        samesite="lax",
        path="/api/v1",
    )
    return UserView.model_validate(user)


@router.get("/auth/me")
def me(user: CurrentUser) -> UserView:
    return UserView.model_validate(user)


@router.post("/auth/logout", status_code=204)
def logout(user: CurrentUser, settings: AppSettings) -> Response:
    response = Response(status_code=204)
    response.delete_cookie(
        COOKIE,
        path="/api/v1",
        secure=settings.auth_cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return response


@router.get("/assignees", tags=["memberships"])
def assignees(user: Employer, db: ReadDB, page: PageQuery) -> Page[AccountSummary]:
    statement = (
        select(User)
        .join(Membership, Membership.virtual_hr_id == User.id)
        .where(Membership.employer_id == user.id, User.role == Role.VIRTUAL_HR)
        .order_by(User.name, User.id)
    )
    return paginate(db, statement, page, AccountSummary)


@router.get("/employers", tags=["memberships"])
def employers(user: VirtualHR, db: ReadDB, page: PageQuery) -> Page[AccountSummary]:
    statement = (
        select(User)
        .join(Membership, Membership.employer_id == User.id)
        .where(Membership.virtual_hr_id == user.id, User.role == Role.EMPLOYER)
        .order_by(User.name, User.id)
    )
    return paginate(db, statement, page, AccountSummary)
