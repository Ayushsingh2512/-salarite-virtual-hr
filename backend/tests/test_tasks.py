from fastapi.testclient import TestClient

from app.core.config import Settings
from app.db import make_engine
from tests.helpers import (
    API,
    EMPLOYER,
    HR,
    OTHER_EMPLOYER,
    OTHER_HR,
    body,
    create_task,
    login_headers,
)


def test_task_assignment_search_metadata_and_ownership(client: TestClient) -> None:
    employer = login_headers(client, EMPLOYER)
    other_employer = login_headers(client, OTHER_EMPLOYER)
    hr = login_headers(client, HR)
    other_hr = login_headers(client, OTHER_HR)
    created = create_task(
        client,
        employer,
        title="Review 100% portfolios",
        due_at="2031-06-01T12:00:00+05:30",
    )
    url = f"{API}/tasks/{created['id']}"
    assert created["status"] == "pending"
    assert created["progress"] == 0
    assert created["due_at"] == "2031-06-01T06:30:00Z"

    data = {"title": "Private", "description": "Draft shortlist", "assignee_id": 4}
    assert client.post(f"{API}/tasks", headers=employer, json=data).status_code == 404
    assert client.post(f"{API}/tasks", headers=hr, json=data).status_code == 403
    for actor in (other_employer, other_hr):
        assert client.get(url, headers=actor).status_code == 404
        assert client.get(f"{url}/updates", headers=actor).status_code == 404
        assert body(client.get(f"{API}/tasks", headers=actor))["total"] == 0
    assert (
        client.patch(url, headers=other_hr, json={"status": "in_progress"}).status_code
        == 404
    )
    assert client.patch(url, headers=employer, json={"progress": 10}).status_code == 403

    result = body(
        client.get(
            f"{API}/tasks",
            headers=hr,
            params={
                "q": "%",
                "status": "pending",
                "priority": "high",
                "limit": 1,
                "offset": 0,
            },
        )
    )
    assert result["total"] == 1
    assert result["items"] == [created]
    assert body(client.get(f"{API}/tasks", headers=hr, params={"q": "_"}))["total"] == 0
    edited = body(
        client.patch(
            f"{url}/metadata",
            headers=employer,
            json={
                "priority": "urgent",
                "description": "Revised screening rubric",
                "due_at": None,
            },
        )
    )
    assert edited["due_at"] is None
    assert edited["priority"] == "urgent"
    assert (
        client.patch(
            f"{url}/metadata", headers=employer, json={"assignee_id": 4}
        ).status_code
        == 422
    )
    assert (
        client.patch(f"{url}/metadata", headers=hr, json={"title": "Other"}).status_code
        == 403
    )


def test_task_transitions_progress_and_updates(client: TestClient) -> None:
    employer = login_headers(client, EMPLOYER)
    hr = login_headers(client, HR)
    task = create_task(client, employer)
    url = f"{API}/tasks/{task['id']}"
    for invalid in (
        {"progress": 101},
        {"progress": -1},
        {"progress": 1.2},
        {"progress": True},
        {"note": ""},
        {"status": None},
        {},
    ):
        assert client.patch(url, headers=hr, json=invalid).status_code == 422
    for conflict in (
        {"progress": 20},
        {"status": "completed"},
        {"status": "cancelled"},
    ):
        assert client.patch(url, headers=hr, json=conflict).status_code == 409

    started = body(client.patch(url, headers=hr, json={"status": "in_progress"}))
    assert started["progress"] == 0
    assert client.patch(url, headers=hr, json={"status": "pending"}).status_code == 409
    foreign = {**hr, "Origin": "https://foreign.example.com"}
    assert client.patch(url, headers=foreign, json={"progress": 42}).status_code == 403
    assert (
        client.patch(
            url, headers={"Cookie": hr["Cookie"]}, json={"progress": 42}
        ).status_code
        == 403
    )

    progress = {"progress": 42, "note": "Reviewed five portfolios."}
    assert body(client.patch(url, headers=hr, json=progress))["progress"] == 42
    assert client.patch(url, headers=hr, json={"progress": 42}).status_code == 200
    assert (
        client.patch(
            url, headers=hr, json={"status": "completed", "progress": 99}
        ).status_code
        == 409
    )
    completed = body(client.patch(url, headers=hr, json={"status": "completed"}))
    assert (completed["status"], completed["progress"]) == ("completed", 100)
    assert client.post(f"{url}/cancel", headers=employer).status_code == 409
    assert client.patch(url, headers=hr, json={"note": "too late"}).status_code == 409

    updates = body(
        client.get(f"{url}/updates", headers=employer, params={"limit": 2, "offset": 1})
    )
    assert updates["total"] == 4
    assert [
        (row["previous_progress"], row["progress"], row["note"])
        for row in updates["items"]
    ] == [
        (0, 42, "Reviewed five portfolios."),
        (0, 0, None),
    ]
    assert updates["items"][0]["author_id"] == 2

    another = create_task(client, employer)
    cancel_url = f"{API}/tasks/{another['id']}/cancel"
    assert client.post(cancel_url, headers=hr).status_code == 403
    assert body(client.post(cancel_url, headers=employer))["status"] == "cancelled"
    assert client.post(cancel_url, headers=employer).status_code == 409


def test_task_and_history_rollback_together(
    client: TestClient, settings: Settings
) -> None:
    employer = login_headers(client, EMPLOYER)
    hr = login_headers(client, HR)
    task = create_task(client, employer)
    url = f"{API}/tasks/{task['id']}"
    engine = make_engine(settings.sqlite_path)
    try:
        with engine.begin() as connection:
            connection.exec_driver_sql("""
                CREATE TRIGGER test_reject_history BEFORE INSERT ON task_updates
                BEGIN SELECT RAISE(ABORT, 'test history failure'); END
            """)
    finally:
        engine.dispose()
    failure = client.patch(
        url, headers=hr, json={"status": "in_progress", "progress": 25}
    )
    assert body(failure, 500) == {"detail": "Database operation failed"}
    assert body(client.get(url, headers=employer)) == task
    assert body(client.get(f"{url}/updates", headers=employer))["total"] == 1
