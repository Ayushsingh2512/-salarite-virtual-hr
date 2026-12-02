from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier

from fastapi.testclient import TestClient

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


def test_scheduling_validation_and_ownership(client: TestClient) -> None:
    employer = login_headers(client, EMPLOYER)
    hr = login_headers(client, HR)
    other_hr = login_headers(client, OTHER_HR)
    other_employer = login_headers(client, OTHER_EMPLOYER)
    task = create_task(client, employer)
    collection = f"{API}/interviews"

    assert (
        client.post(collection, headers=employer, json=interview_payload()).status_code
        == 403
    )
    assert (
        client.post(collection, headers=other_hr, json=interview_payload()).status_code
        == 404
    )
    other_task = create_task(client, other_employer, assignee_id=4)
    wrong_task = interview_payload(task_id=other_task["id"])
    assert client.post(collection, headers=hr, json=wrong_task).status_code == 404

    for fields in (
        {"candidate_email": "invalid"},
        {"duration_minutes": 0},
        {"duration_minutes": 481},
        {"starts_at": "2020-06-01T00:00:00Z"},
        {"starts_at": "2035-06-01T00:00:00"},
        {"starts_at": "9999-12-31T23:59:00Z"},
        {"mode": "other"},
    ):
        invalid = client.post(collection, headers=hr, json=interview_payload(**fields))
        assert invalid.status_code == 422, invalid.text

    start = datetime.now(UTC) + timedelta(days=3)
    created = body(
        client.post(
            collection,
            headers=hr,
            json=interview_payload(
                starts_at=start.isoformat(),
                task_id=task["id"],
            ),
        ),
        201,
    )
    url = f"{collection}/{created['id']}"
    assert created["scheduled_by_id"] == 2
    assert created["employer_id"] == 1
    assert created["task_id"] == task["id"]
    assert body(client.get(url, headers=employer)) == created
    for actor in (other_employer, other_hr):
        assert client.get(url, headers=actor).status_code == 404
        assert body(client.get(collection, headers=actor))["total"] == 0
    assert client.patch(url, headers=other_hr, json={"mode": "chat"}).status_code == 404
    assert client.patch(url, headers=employer, json={"mode": "chat"}).status_code == 403
    assert client.post(f"{url}/cancel", headers=employer).status_code == 403

    adjusted = body(
        client.patch(
            url,
            headers=hr,
            json={
                "starts_at": (start + timedelta(hours=2)).isoformat(),
                "duration_minutes": 45,
                "mode": "chat",
            },
        )
    )
    assert adjusted["duration_minutes"] == 45
    assert adjusted["mode"] == "chat"
    ends_at = datetime.fromisoformat(adjusted["ends_at"])
    assert ends_at == start + timedelta(hours=2, minutes=45)
    scheduled = body(
        client.get(collection, headers=employer, params={"status": "scheduled"})
    )
    assert scheduled["items"] == [adjusted]


def test_overlap_and_interview_lifecycle(client: TestClient) -> None:
    hr = login_headers(client, HR)
    other_hr = login_headers(client, OTHER_HR)
    collection = f"{API}/interviews"
    start = datetime.now(UTC) + timedelta(days=2)
    original = interview_payload(starts_at=start.isoformat(), mode="voice")
    first = body(client.post(collection, headers=hr, json=original), 201)
    first_url = f"{collection}/{first['id']}"

    overlaps = {**original, "starts_at": (start + timedelta(minutes=29)).isoformat()}
    assert client.post(collection, headers=hr, json=overlaps).status_code == 409
    another_scheduler = {**overlaps, "employer_id": 3}
    assert (
        client.post(collection, headers=other_hr, json=another_scheduler).status_code
        == 201
    )
    adjacent = {**original, "starts_at": (start + timedelta(minutes=30)).isoformat()}
    second = body(client.post(collection, headers=hr, json=adjacent), 201)
    second_url = f"{collection}/{second['id']}"

    reschedule_overlap = {"starts_at": (start + timedelta(minutes=15)).isoformat()}
    assert (
        client.patch(second_url, headers=hr, json=reschedule_overlap).status_code == 409
    )
    assert client.post(f"{first_url}/complete", headers=hr).status_code == 409
    assert (
        body(client.post(f"{first_url}/start", headers=hr))["status"] == "in_progress"
    )
    assert client.post(f"{second_url}/start", headers=hr).status_code == 409
    assert (
        client.patch(first_url, headers=hr, json={"duration_minutes": 45}).status_code
        == 409
    )
    assert (
        body(client.post(f"{first_url}/complete", headers=hr))["status"] == "completed"
    )
    assert client.post(f"{first_url}/cancel", headers=hr).status_code == 409
    assert (
        body(client.post(f"{second_url}/cancel", headers=hr))["status"] == "cancelled"
    )
    assert client.post(f"{second_url}/start", headers=hr).status_code == 409
    assert client.post(collection, headers=hr, json=original).status_code == 201
    assert client.post(collection, headers=hr, json=adjacent).status_code == 201


def test_concurrent_booking_allows_only_one_request(client: TestClient) -> None:
    hr = login_headers(client, HR)
    payload = interview_payload()
    simultaneous = Barrier(2, timeout=5)

    def book() -> int:
        simultaneous.wait()
        return client.post(f"{API}/interviews", headers=hr, json=payload).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        first = executor.submit(book)
        second = executor.submit(book)
        assert sorted([first.result(timeout=15), second.result(timeout=15)]) == [
            201,
            409,
        ]
    assert body(client.get(f"{API}/interviews", headers=hr))["total"] == 1
