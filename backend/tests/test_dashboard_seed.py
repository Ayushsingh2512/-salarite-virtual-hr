from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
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


def test_dashboard_reflects_updates_for_both_roles(client: TestClient) -> None:
    employer = login_headers(client, EMPLOYER)
    hr = login_headers(client, HR)
    outsider = login_headers(client, OTHER_EMPLOYER)
    other_hr = login_headers(client, OTHER_HR)
    owned_tasks = [
        create_task(client, employer, title=f"Screen applicants {n}") for n in range(4)
    ]
    create_task(client, outsider, assignee_id=4)

    in_progress_url = f"{API}/tasks/{owned_tasks[1]['id']}"
    complete_url = f"{API}/tasks/{owned_tasks[2]['id']}"
    for url in (in_progress_url, complete_url):
        body(
            client.patch(
                url, headers=hr, json={"status": "in_progress", "progress": 25}
            )
        )
    body(
        client.patch(
            complete_url,
            headers=hr,
            json={"status": "completed", "note": "Shortlisted."},
        )
    )
    body(client.post(f"{API}/tasks/{owned_tasks[3]['id']}/cancel", headers=employer))

    collection = f"{API}/interviews"
    interview = body(client.post(collection, headers=hr, json=interview_payload()), 201)
    body(
        client.post(
            collection, headers=other_hr, json=interview_payload(employer_id=3)
        ),
        201,
    )
    for role, actor in (("employer", employer), ("virtual_hr", hr)):
        response = client.get(f"{API}/dashboard/summary", headers=actor)
        assert response.headers["cache-control"] == "no-store"
        summary = body(response)
        assert summary["role"] == role
        assert summary["total_tasks"] == 4
        assert summary["pending_tasks"] == 1
        assert summary["in_progress_tasks"] == 1
        assert summary["completed_tasks"] == 1
        assert summary["cancelled_tasks"] == 1
        assert summary["upcoming_interviews"] == 1
        assert summary["next_interviews"] == [interview]
        assert summary["recent_task_activity"][1]["note"] == "Shortlisted."
    cancel = client.post(f"{collection}/{interview['id']}/cancel", headers=hr)
    assert cancel.status_code == 200
    assert (
        body(client.get(f"{API}/dashboard/summary", headers=employer))[
            "upcoming_interviews"
        ]
        == 0
    )
    assert (
        body(client.get(f"{API}/dashboard/summary", headers=outsider))["total_tasks"]
        == 1
    )


def test_demo_seed_is_idempotent_and_persists_after_restart(settings: Settings) -> None:
    assert seed_demo(settings) is True
    with TestClient(create_app(settings)) as first_run:
        actor = login_headers(first_run, EMPLOYER)
        tasks = body(first_run.get(f"{API}/tasks", headers=actor))
        assert tasks["total"] == 4
        assert {task["status"] for task in tasks["items"]} == {
            "pending",
            "in_progress",
            "completed",
            "cancelled",
        }
        pending = next(task for task in tasks["items"] if task["status"] == "pending")
        edited_title = "Edited demo screening task"
        url = f"{API}/tasks/{pending['id']}"
        body(
            first_run.patch(
                f"{url}/metadata", headers=actor, json={"title": edited_title}
            )
        )
        interviews = body(first_run.get(f"{API}/interviews", headers=actor))
        assert {item["mode"] for item in interviews["items"]} == {
            "voice",
            "video",
            "chat",
        }
        assert interviews["total"] == 3

    assert seed_demo(settings) is False
    with TestClient(create_app(settings)) as second_run:
        actor = login_headers(second_run, EMPLOYER)
        assert body(second_run.get(url, headers=actor))["title"] == edited_title
        assert body(second_run.get(f"{API}/tasks", headers=actor))["total"] == 4
        assert body(second_run.get(f"{API}/interviews", headers=actor)) == interviews
        summary = body(second_run.get(f"{API}/dashboard/summary", headers=actor))
        assert len(summary["recent_task_activity"]) == 8
        internal_hr = login_headers(second_run, HR)
        assert (
            body(second_run.get(f"{API}/auth/me", headers=internal_hr))["role"]
            == "virtual_hr"
        )
