from datetime import UTC, datetime, timedelta
from secrets import token_urlsafe
from typing import Any

from fastapi.testclient import TestClient
from httpx2 import Response

from app.auth import COOKIE

API = "/api/v1"
API_ORIGIN = "http://testserver"
EMPLOYER = "employer@example.com"
HR = "hr@example.com"
OTHER_EMPLOYER = "other-employer@example.com"
OTHER_HR = "other-hr@example.com"
PASSWORD = token_urlsafe(18)
SIGNING_KEY = token_urlsafe(48)


def body(response: Response, status: int = 200) -> dict[str, Any]:
    assert response.status_code == status, response.text
    result: dict[str, Any] = response.json()
    return result


def credentials(email: str) -> dict[str, str]:
    return {"email": email, "password": PASSWORD}


def login_headers(client: TestClient, email: str) -> dict[str, str]:
    response = client.post(f"{API}/auth/login", json=credentials(email))
    body(response)
    token = response.cookies.get(COOKIE)
    assert token is not None
    client.cookies.clear()
    return {"Cookie": f"{COOKIE}={token}", "Origin": API_ORIGIN}


def create_task(
    client: TestClient, employer: dict[str, str], **changes: object
) -> dict[str, Any]:
    data: dict[str, object] = {
        "title": "Screen frontend portfolios",
        "description": "Review the React projects and share a shortlist.",
        "assignee_id": 2,
        "priority": "high",
    }
    data.update(changes)
    return body(client.post(f"{API}/tasks", headers=employer, json=data), 201)


def interview_payload(**changes: object) -> dict[str, object]:
    data: dict[str, object] = {
        "employer_id": 1,
        "candidate_name": "Isha Das",
        "candidate_email": "isha.das@example.com",
        "job_title": "Frontend Engineer",
        "starts_at": (datetime.now(UTC) + timedelta(days=2)).isoformat(),
        "duration_minutes": 30,
        "mode": "video",
    }
    data.update(changes)
    return data
