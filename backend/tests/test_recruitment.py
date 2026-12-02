import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db import initialize_schema, make_engine
from app.models import Candidate, Interview, JobOpening, Task
from app.seed import seed_demo
from tests.helpers import (
    API,
    EMPLOYER,
    HR,
    OTHER_EMPLOYER,
    OTHER_HR,
    body,
    create_task,
    interview_payload,
    login_headers,
)

OPENING = {
    "title": "Onboarding Engineer",
    "department": "Engineering",
    "description": "Own implementation for a startup onboarding team.",
    "employment_type": "full_time",
}


def opening(client: TestClient, actor: dict[str, str]) -> dict[str, Any]:
    return body(client.post(f"{API}/job-openings", headers=actor, json=OPENING), 201)


def application(
    client: TestClient,
    actor: dict[str, str],
    opening_id: int,
    email: str = "kiara@example.com",
) -> dict[str, Any]:
    return body(
        client.post(
            f"{API}/candidates",
            headers=actor,
            json={
                "job_opening_id": opening_id,
                "full_name": "Kiara Desai",
                "email": email,
                "experience": "3 years",
            },
        ),
        201,
    )


def shortlist(client: TestClient, hr: dict[str, str], url: str) -> None:
    for stage in ("screening", "shortlisted"):
        body(client.post(f"{url}/stage", headers=hr, json={"stage": stage}))


def test_opening_management_and_related_tasks(client: TestClient) -> None:
    employer = login_headers(client, EMPLOYER)
    hr = login_headers(client, HR)
    outsider = login_headers(client, OTHER_EMPLOYER)
    other_hr = login_headers(client, OTHER_HR)
    assert (
        client.post(f"{API}/job-openings", headers=hr, json=OPENING).status_code == 403
    )
    job = opening(client, employer)
    url = f"{API}/job-openings/{job['id']}"
    assert body(client.get(url, headers=hr))["status"] == "open"
    assert client.get(url, headers=other_hr).status_code == 404
    assert (
        client.patch(url, headers=outsider, json={"title": "Attempt"}).status_code
        == 404
    )
    assert client.patch(url, headers=hr, json={"title": "Attempt"}).status_code == 403
    changed = body(client.patch(url, headers=employer, json={"department": "Product"}))
    assert changed["department"] == "Product"
    task = create_task(client, employer, job_opening_id=job["id"])
    result = body(
        client.get(f"{API}/tasks", headers=hr, params={"job_opening_id": job["id"]})
    )
    assert result["items"][0]["id"] == task["id"]
    assert body(client.post(f"{url}/close", headers=employer))["status"] == "closed"
    candidate = {
        "job_opening_id": job["id"],
        "full_name": "Blocked",
        "email": "blocked@example.com",
    }
    assert (
        client.post(f"{API}/candidates", headers=hr, json=candidate).status_code == 409
    )


def test_candidate_scope_duplicates_search_and_edits(client: TestClient) -> None:
    employer = login_headers(client, EMPLOYER)
    hr = login_headers(client, HR)
    outsider = login_headers(client, OTHER_EMPLOYER)
    other_hr = login_headers(client, OTHER_HR)
    job = opening(client, employer)
    candidate = application(client, hr, job["id"], "KIARA@EXAMPLE.COM")
    assert candidate["email"] == "kiara@example.com"
    url = f"{API}/candidates/{candidate['id']}"
    payload = {
        "job_opening_id": job["id"],
        "full_name": "Duplicate",
        "email": "Kiara@example.com",
    }
    assert (
        client.post(f"{API}/candidates", headers=employer, json=payload).status_code
        == 409
    )
    assert (
        client.post(f"{API}/candidates", headers=other_hr, json=payload).status_code
        == 404
    )
    assert (
        application(client, employer, opening(client, employer)["id"])["id"]
        != candidate["id"]
    )
    for actor in (outsider, other_hr):
        assert client.get(url, headers=actor).status_code == 404
        assert client.get(f"{url}/history", headers=actor).status_code == 404
        assert client.get(f"{url}/interviews", headers=actor).status_code == 404
        assert (
            client.patch(url, headers=actor, json={"phone": "123"}).status_code == 404
        )
        assert body(client.get(f"{API}/candidates", headers=actor))["total"] == 0
    for term in ("KIARA", "kiara@example.com", "Onboarding"):
        result = body(
            client.get(
                f"{API}/candidates",
                headers=hr,
                params={
                    "job_opening_id": job["id"],
                    "stage": "applied",
                    "q": term,
                    "limit": 1,
                },
            )
        )
        assert result["total"] == 1
        assert result["items"][0]["id"] == candidate["id"]
    patched = body(
        client.patch(
            url, headers=hr, json={"phone": "+1 202 555 0132", "skills": "React"}
        )
    )
    assert patched["skills"] == "React"
    assert (
        body(client.patch(url, headers=employer, json={"phone": None}))["phone"] is None
    )


def test_transitions_atomic_history_and_dashboard(
    client: TestClient, settings: Settings
) -> None:
    employer = login_headers(client, EMPLOYER)
    hr = login_headers(client, HR)
    job = opening(client, employer)
    candidate = application(client, hr, job["id"])
    url = f"{API}/candidates/{candidate['id']}"
    stage_url = f"{url}/stage"
    assert (
        client.post(stage_url, headers=hr, json={"stage": "shortlisted"}).status_code
        == 409
    )
    assert (
        client.post(
            stage_url, headers=hr, json={"stage": "rejected", "note": "No"}
        ).status_code
        == 403
    )
    body(client.post(stage_url, headers=hr, json={"stage": "screening"}))
    body(
        client.post(
            stage_url, headers=hr, json={"stage": "applied", "note": "Correct entry"}
        )
    )
    shortlist(client, hr, url)
    body(client.post(stage_url, headers=hr, json={"stage": "interviewing"}))
    assert (
        client.post(
            stage_url, headers=hr, json={"stage": "selected", "note": "Yes"}
        ).status_code
        == 403
    )
    assert (
        client.post(stage_url, headers=employer, json={"stage": "selected"}).status_code
        == 422
    )

    engine = make_engine(settings.sqlite_path)
    try:
        with engine.begin() as connection:
            connection.exec_driver_sql("""
                CREATE TRIGGER reject_test_history
                BEFORE INSERT ON candidate_stage_history
                BEGIN SELECT RAISE(ABORT, 'test history failure'); END
            """)
        attempted = client.post(
            stage_url, headers=employer, json={"stage": "selected", "note": "Passed"}
        )
        assert attempted.status_code == 500
        unchanged = body(client.get(url, headers=employer))
        assert unchanged["stage"] == "interviewing"
        assert body(client.get(f"{url}/history", headers=hr))["total"] == 6
        with engine.begin() as connection:
            connection.exec_driver_sql("DROP TRIGGER reject_test_history")
    finally:
        engine.dispose()

    selected = body(
        client.post(
            stage_url,
            headers=employer,
            json={"stage": "selected", "note": "Passed rubric"},
        )
    )
    assert selected["stage"] == "selected"
    assert (
        client.post(
            stage_url, headers=employer, json={"stage": "rejected", "note": "No"}
        ).status_code
        == 409
    )
    counts = body(client.get(f"{API}/job-openings/{job['id']}", headers=employer))[
        "stage_counts"
    ]
    assert counts["selected"] == 1
    for actor in (employer, hr):
        dashboard = body(client.get(f"{API}/dashboard/summary", headers=actor))
        assert dashboard["candidate_counts"] == counts
        assert dashboard["recent_candidate_activity"][0]["note"] == "Passed rubric"


def test_linked_booking_feedback_and_legacy_booking(client: TestClient) -> None:
    employer = login_headers(client, EMPLOYER)
    hr = login_headers(client, HR)
    stranger = login_headers(client, OTHER_HR)
    job = opening(client, employer)
    candidate = application(client, hr, job["id"])
    c_url = f"{API}/candidates/{candidate['id']}"
    data = interview_payload(candidate_id=candidate["id"])
    for field in ("candidate_name", "candidate_email", "job_title"):
        del data[field]
    int_url = f"{API}/interviews"
    assert client.post(int_url, headers=hr, json=data).status_code == 409
    shortlist(client, hr, c_url)
    assert client.post(int_url, headers=stranger, json=data).status_code == 404
    assert (
        client.post(int_url, headers=hr, json={**data, "employer_id": 3}).status_code
        == 404
    )
    task = create_task(client, employer, job_opening_id=job["id"])
    interview = body(
        client.post(int_url, headers=hr, json={**data, "task_id": task["id"]}), 201
    )
    assert interview["candidate_id"] == candidate["id"]
    assert interview["candidate_name"] == candidate["full_name"]
    assert interview["candidate_email"] == candidate["email"]
    assert interview["job_title"] == job["title"]
    assert body(client.get(c_url, headers=employer))["stage"] == "interviewing"
    assert (
        body(client.get(f"{c_url}/history", headers=employer))["items"][0]["note"]
        == "Interview scheduled."
    )
    assert client.post(int_url, headers=hr, json=data).status_code == 409
    url = f"{int_url}/{interview['id']}"
    feedback = {"feedback": "Strong customer onboarding example."}
    assert client.patch(f"{url}/feedback", headers=hr, json=feedback).status_code == 409
    body(client.post(f"{url}/start", headers=hr))
    body(client.post(f"{url}/complete", headers=hr))
    assert (
        client.patch(f"{url}/feedback", headers=employer, json=feedback).status_code
        == 403
    )
    assert (
        client.patch(f"{url}/feedback", headers=stranger, json=feedback).status_code
        == 404
    )
    body(client.patch(f"{url}/feedback", headers=hr, json=feedback))
    history = body(client.get(f"{c_url}/interviews", headers=employer))
    assert history["items"][0]["feedback"] == feedback["feedback"]
    assert body(client.get(c_url, headers=employer))["stage"] == "interviewing"
    legacy = body(
        client.post(
            int_url,
            headers=hr,
            json=interview_payload(starts_at=interview["ends_at"]),
        ),
        201,
    )
    assert legacy["candidate_id"] is None


def test_v1_migration_preserves_existing_rows_and_extends_demo_once(
    settings: Settings,
) -> None:
    fixture = Path(__file__).with_name("fixtures") / "v1_schema.sql"
    with closing(sqlite3.connect(settings.sqlite_path)) as legacy:
        legacy.executescript(fixture.read_text(encoding="utf-8"))
    engine = make_engine(settings.sqlite_path)
    try:
        with engine.connect() as connection:
            before = {
                table: connection.exec_driver_sql(
                    f"SELECT * FROM {table} ORDER BY 1"
                ).all()
                for table in ("users", "tasks", "interviews", "task_updates")
            }
        initialize_schema(engine)
        initialize_schema(engine)
        with engine.connect() as connection:
            assert connection.exec_driver_sql("PRAGMA user_version").scalar_one() == 2
            assert connection.exec_driver_sql("PRAGMA foreign_key_check").all() == []
            for table, rows in before.items():
                after = connection.exec_driver_sql(
                    f"SELECT * FROM {table} ORDER BY 1"
                ).all()
                original_columns = [row[: len(rows[0])] for row in after]
                assert original_columns == [tuple(row) for row in rows]
            associations = (
                connection.exec_driver_sql("SELECT candidate_id FROM interviews")
                .scalars()
                .all()
            )
            assert associations == [None] * 3

        assert seed_demo(settings) is True
        assert seed_demo(settings) is False
        with Session(engine) as db:
            assert len(db.scalars(select(JobOpening)).all()) == 3
            assert len(db.scalars(select(Candidate)).all()) == 12
            assert (
                len(
                    db.scalars(
                        select(Interview).where(Interview.candidate_id.is_not(None))
                    ).all()
                )
                == 3
            )
            assert (
                len(
                    db.scalars(
                        select(Task).where(Task.job_opening_id.is_not(None))
                    ).all()
                )
                == 3
            )
    finally:
        engine.dispose()
