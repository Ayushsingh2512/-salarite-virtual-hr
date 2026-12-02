from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient

from app.auth import ALGORITHM, AUDIENCE, COOKIE, ISSUER
from tests.helpers import (
    API,
    API_ORIGIN,
    EMPLOYER,
    HR,
    SIGNING_KEY,
    body,
    credentials,
    login_headers,
)


def test_login_me_logout_and_role_permissions(client: TestClient) -> None:
    login = client.post(f"{API}/auth/login", json=credentials(EMPLOYER.upper()))
    user = body(login)
    assert user["role"] == "employer"
    assert user["email"] == EMPLOYER
    assert "password_hash" not in user
    assert "httponly" in login.headers["set-cookie"].lower()
    assert "samesite=lax" in login.headers["set-cookie"].lower()
    assert login.headers["cache-control"] == "no-store"
    assert body(client.get(f"{API}/auth/me")) == user
    assignees = body(client.get(f"{API}/assignees"))
    assert [account["email"] for account in assignees["items"]] == [HR]
    assert client.get(f"{API}/employers").status_code == 403
    assert client.post(f"{API}/auth/logout").status_code == 403
    logout = client.post(f"{API}/auth/logout", headers={"Origin": API_ORIGIN})
    assert logout.status_code == 204
    assert client.get(f"{API}/auth/me").status_code == 401

    hr = login_headers(client, HR)
    assert client.get(f"{API}/assignees", headers=hr).status_code == 403
    employers = body(client.get(f"{API}/employers", headers=hr))
    assert [account["email"] for account in employers["items"]] == [EMPLOYER]


def test_failed_login_does_not_disclose_user_or_password(client: TestClient) -> None:
    for email in [EMPLOYER, "unknown@example.com"]:
        response = client.post(
            f"{API}/auth/login", json={"email": email, "password": "wrong"}
        )
        assert body(response, 401) == {"detail": "Invalid email or password"}
        assert not response.cookies
    invalid = client.post(
        f"{API}/auth/login", json={"email": EMPLOYER, "password": "x" * 129}
    )
    assert "input" not in body(invalid, 422)["detail"][0]
    foreign_login = client.post(
        f"{API}/auth/login",
        headers={"Origin": "https://foreign.example.com"},
        json=credentials(EMPLOYER),
    )
    assert foreign_login.status_code == 403


@pytest.mark.parametrize(
    "case", ["expired", "signature", "missing_exp", "audience", "algorithm", "user"]
)
def test_jwt_validation(client: TestClient, case: str) -> None:
    now = datetime.now(UTC)
    payload: dict[str, object] = {
        "sub": "1",
        "iat": now - timedelta(minutes=2),
        "exp": now + timedelta(minutes=5),
        "iss": ISSUER,
        "aud": AUDIENCE,
    }
    key = SIGNING_KEY
    algorithm = ALGORITHM
    match case:
        case "expired":
            payload["exp"] = now - timedelta(seconds=1)
        case "signature":
            key = SIGNING_KEY[::-1]
        case "missing_exp":
            del payload["exp"]
        case "audience":
            payload["aud"] = "unrelated"
        case "algorithm":
            algorithm = "HS384"
        case "user":
            payload["sub"] = "999"
    token = jwt.encode(payload, key, algorithm=algorithm)
    response = client.get(f"{API}/auth/me", headers={"Cookie": f"{COOKIE}={token}"})
    assert response.status_code == 401
