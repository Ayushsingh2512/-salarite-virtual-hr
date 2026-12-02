from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import Field, StringConstraints
from sqlalchemy import or_, select

from app import tasks as service
from app.auth import CurrentUser, Employer, VirtualHR
from app.core.schemas import (
    SQLITE_MAX_INT,
    Description,
    EntityID,
    Input,
    Note,
    Output,
    Page,
    PageQuery,
    Pagination,
    Patch,
    Percent,
    PositiveID,
    Title,
    paginate,
)
from app.core.time import IncomingTimestamp, UTCTimestamp, store_utc
from app.db import ReadDB, WriteDB
from app.models import Priority, Task, TaskStatus, TaskUpdate
from app.recruitment import get_opening

router = APIRouter(prefix="/tasks", tags=["tasks"])


class TaskCreate(Input):
    title: Title
    description: Description
    assignee_id: PositiveID
    priority: Priority = Priority.MEDIUM
    due_at: IncomingTimestamp | None = None
    job_opening_id: PositiveID | None = None


class TaskMetadataPatch(Patch):
    nullable_fields = frozenset({"due_at", "job_opening_id"})

    title: Title | None = None
    description: Description | None = None
    priority: Priority | None = None
    due_at: IncomingTimestamp | None = None
    job_opening_id: PositiveID | None = None


class TaskProgressPatch(Patch):
    status: TaskStatus | None = None
    progress: Percent | None = None
    note: Note | None = None


class TaskFilters(Pagination):
    job_opening_id: Annotated[int, Field(gt=0, le=SQLITE_MAX_INT)] | None = None
    status: TaskStatus | None = None
    priority: Priority | None = None
    q: (
        Annotated[
            str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)
        ]
        | None
    ) = None


class TaskView(Output):
    id: int
    title: str
    description: str
    employer_id: int
    assignee_id: int
    job_opening_id: int | None
    priority: Priority
    status: TaskStatus
    progress: int
    due_at: UTCTimestamp | None
    created_at: UTCTimestamp
    updated_at: UTCTimestamp


class TaskUpdateView(Output):
    id: int
    task_id: int
    author_id: int
    previous_status: TaskStatus | None
    previous_progress: int | None
    status: TaskStatus
    progress: int
    note: str | None
    created_at: UTCTimestamp


@router.post("", status_code=201)
def create_task(data: TaskCreate, user: Employer, db: WriteDB) -> TaskView:
    if data.job_opening_id is not None:
        get_opening(db, user, data.job_opening_id)
    task = Task(
        title=data.title,
        description=data.description,
        employer_id=user.id,
        assignee_id=data.assignee_id,
        job_opening_id=data.job_opening_id,
        priority=data.priority,
        due_at=store_utc(data.due_at) if data.due_at is not None else None,
    )
    return TaskView.model_validate(service.create_task(db, task))


@router.get("")
def list_tasks(
    user: CurrentUser, db: ReadDB, filters: Annotated[TaskFilters, Query()]
) -> Page[TaskView]:
    statement = select(Task).where(service.task_scope(user))
    if filters.job_opening_id is not None:
        get_opening(db, user, filters.job_opening_id)
        statement = statement.where(Task.job_opening_id == filters.job_opening_id)
    if filters.status is not None:
        statement = statement.where(Task.status == filters.status)
    if filters.priority is not None:
        statement = statement.where(Task.priority == filters.priority)
    if filters.q is not None:
        statement = statement.where(
            or_(
                Task.title.icontains(filters.q, autoescape=True),
                Task.description.icontains(filters.q, autoescape=True),
            )
        )
    return paginate(
        db,
        statement.order_by(Task.updated_at.desc(), Task.id.desc()),
        filters,
        TaskView,
    )


@router.get("/{task_id}")
def task_details(task_id: EntityID, user: CurrentUser, db: ReadDB) -> TaskView:
    return TaskView.model_validate(service.get_task(db, user, task_id))


@router.get("/{task_id}/updates")
def task_updates(
    task_id: EntityID, user: CurrentUser, db: ReadDB, page: PageQuery
) -> Page[TaskUpdateView]:
    task = service.get_task(db, user, task_id)
    statement = (
        select(TaskUpdate)
        .where(TaskUpdate.task_id == task.id)
        .order_by(TaskUpdate.created_at.desc(), TaskUpdate.id.desc())
    )
    return paginate(db, statement, page, TaskUpdateView)


@router.patch("/{task_id}/metadata")
def edit_metadata(
    task_id: EntityID, data: TaskMetadataPatch, user: Employer, db: WriteDB
) -> TaskView:
    task = service.get_task(db, user, task_id)
    service.require_active_task(task)
    if data.title is not None:
        task.title = data.title
    if data.description is not None:
        task.description = data.description
    if data.priority is not None:
        task.priority = data.priority
    if "due_at" in data.model_fields_set:
        task.due_at = store_utc(data.due_at) if data.due_at is not None else None
    if "job_opening_id" in data.model_fields_set:
        if data.job_opening_id is not None:
            get_opening(db, user, data.job_opening_id)
        task.job_opening_id = data.job_opening_id
    db.flush()
    return TaskView.model_validate(task)


@router.patch("/{task_id}")
def update_progress(
    task_id: EntityID, data: TaskProgressPatch, user: VirtualHR, db: WriteDB
) -> TaskView:
    task = service.get_task(db, user, task_id)
    service.update_progress(
        db, task, user.id, status=data.status, progress=data.progress, note=data.note
    )
    return TaskView.model_validate(task)


@router.post("/{task_id}/cancel")
def cancel_task(task_id: EntityID, user: Employer, db: WriteDB) -> TaskView:
    task = service.get_task(db, user, task_id)
    service.cancel_task(db, task, user.id)
    return TaskView.model_validate(task)
