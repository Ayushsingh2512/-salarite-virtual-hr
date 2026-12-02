from fastapi import HTTPException
from sqlalchemy import ColumnElement, select
from sqlalchemy.orm import Session

from app.core.time import utc_now
from app.models import Membership, Role, Task, TaskStatus, TaskUpdate, User

ACTIVE_TASKS = {TaskStatus.PENDING, TaskStatus.IN_PROGRESS}
HR_TRANSITIONS = {
    TaskStatus.PENDING: TaskStatus.IN_PROGRESS,
    TaskStatus.IN_PROGRESS: TaskStatus.COMPLETED,
}


def task_scope(user: User) -> ColumnElement[bool]:
    if user.role is Role.EMPLOYER:
        return Task.employer_id == user.id
    return Task.assignee_id == user.id


def get_task(db: Session, user: User, task_id: int) -> Task:
    task = db.scalar(select(Task).where(Task.id == task_id, task_scope(user)))
    if task is None:
        raise HTTPException(404, "Task not found")
    return task


def require_active_task(task: Task) -> None:
    if task.status not in ACTIVE_TASKS:
        raise HTTPException(409, "Task is already closed")


def create_task(db: Session, task: Task) -> Task:
    eligible = db.scalar(
        select(User.id)
        .join(Membership, Membership.virtual_hr_id == User.id)
        .where(
            Membership.employer_id == task.employer_id,
            User.id == task.assignee_id,
            User.role == Role.VIRTUAL_HR,
        )
    )
    if eligible is None:
        raise HTTPException(404, "Assignee not found")
    db.add(task)
    db.flush()
    record_update(db, task, task.employer_id, before=None)
    return task


def record_update(
    db: Session,
    task: Task,
    actor_id: int,
    *,
    before: tuple[TaskStatus, int] | None,
    note: str | None = None,
) -> None:
    previous_status, previous_progress = before if before is not None else (None, None)
    db.add(
        TaskUpdate(
            task_id=task.id,
            author_id=actor_id,
            previous_status=previous_status,
            previous_progress=previous_progress,
            status=task.status,
            progress=task.progress,
            note=note,
            created_at=task.updated_at,
        )
    )
    db.flush()


def update_progress(
    db: Session,
    task: Task,
    actor_id: int,
    *,
    status: TaskStatus | None,
    progress: int | None,
    note: str | None,
) -> None:
    require_active_task(task)
    next_status = status if status is not None else task.status
    if next_status != task.status and HR_TRANSITIONS.get(task.status) != next_status:
        raise HTTPException(409, "Invalid task status transition")

    if next_status is TaskStatus.COMPLETED:
        if progress is not None and progress != 100:
            raise HTTPException(409, "Completed tasks require 100 percent progress")
        next_progress = 100
    else:
        next_progress = task.progress if progress is None else progress
    if next_status is TaskStatus.PENDING and next_progress != 0:
        raise HTTPException(409, "Start the task before updating progress")

    before = (task.status, task.progress)
    if before == (next_status, next_progress) and note is None:
        return

    task.status = next_status
    task.progress = next_progress
    task.updated_at = utc_now()
    record_update(db, task, actor_id, before=before, note=note)


def cancel_task(db: Session, task: Task, actor_id: int) -> None:
    require_active_task(task)
    before = (task.status, task.progress)
    task.status = TaskStatus.CANCELLED
    task.updated_at = utc_now()
    record_update(db, task, actor_id, before=before)
