from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from pydantic_settings import SettingsConfigDict
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.core.config import Settings
from app.db import initialize_schema, make_engine
from app.main import create_app
from app.models import Membership, Role, User
from tests.helpers import (
    API_ORIGIN,
    EMPLOYER,
    HR,
    OTHER_EMPLOYER,
    OTHER_HR,
    PASSWORD,
    SIGNING_KEY,
)


class IsolatedSettings(Settings):
    model_config = SettingsConfigDict(env_file=None)


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return IsolatedSettings(
        database_path=tmp_path / "isolated.sqlite3",
        jwt_secret=SecretStr(SIGNING_KEY),
        auth_cookie_secure=False,
        api_origin=API_ORIGIN,
        frontend_origin="https://frontend.example.com",
        demo_employer_email=EMPLOYER,
        demo_hr_email=HR,
        demo_employer_password=SecretStr(PASSWORD),
        demo_hr_password=SecretStr(PASSWORD),
    )


@pytest.fixture(scope="session")
def test_password_hash() -> str:
    return hash_password(PASSWORD)


@pytest.fixture
def client(settings: Settings, test_password_hash: str) -> Iterator[TestClient]:
    engine = make_engine(settings.sqlite_path)
    try:
        initialize_schema(engine)
        with Session(engine) as db, db.begin():
            accounts = (
                (1, EMPLOYER, Role.EMPLOYER),
                (2, HR, Role.VIRTUAL_HR),
                (3, OTHER_EMPLOYER, Role.EMPLOYER),
                (4, OTHER_HR, Role.VIRTUAL_HR),
            )
            db.add_all(
                User(
                    id=account_id,
                    email=email,
                    name=email.split("@")[0],
                    role=role,
                    password_hash=test_password_hash,
                )
                for account_id, email, role in accounts
            )
            db.flush()
            db.add_all(
                [
                    Membership(employer_id=1, virtual_hr_id=2),
                    Membership(employer_id=3, virtual_hr_id=4),
                ]
            )
    finally:
        engine.dispose()
    with TestClient(create_app(settings)) as test_client:
        yield test_client
