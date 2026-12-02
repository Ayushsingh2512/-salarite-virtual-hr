from datetime import datetime, timedelta
from enum import StrEnum

from fastapi import HTTPException
from sqlalchemy import ColumnElement, select
from sqlalchemy.orm import Session

from app.core.time import utc_now
from app.models import Interview, InterviewStatus, Membership, Role, Task, User

ACTIVE_INTERVIEWS = (InterviewStatus.SCHEDULED, InterviewStatus.IN_PROGRESS)


class InterviewAction(StrEnum):
    START = "start"
    COMPLETE = "complete"
    CANCEL = "cancel"


TRANSITIONS = {
    InterviewAction.START: ({InterviewStatus.SCHEDULED}, InterviewStatus.IN_PROGRESS),
    InterviewAction.COMPLETE: (
        {InterviewStatus.IN_PROGRESS},
        InterviewStatus.COMPLETED,
    ),
    InterviewAction.CANCEL: (set(ACTIVE_INTERVIEWS), InterviewStatus.CANCELLED),
}


def interview_scope(user: User) -> ColumnElement[bool]:
    if user.role is Role.EMPLOYER:
        return Interview.employer_id == user.id
    return Interview.scheduled_by_id == user.id


def get_interview(db: Session, user: User, interview_id: int) -> Interview:
    interview = db.scalar(
        select(Interview).where(Interview.id == interview_id, interview_scope(user))
    )
    if interview is None:
        raise HTTPException(404, "Interview not found")
    return interview


def set_slot(
    db: Session, interview: Interview, starts_at: datetime, duration_minutes: int
) -> None:
    if starts_at <= utc_now():
        raise HTTPException(422, "Interview start time must be in the future")
    try:
        ends_at = starts_at + timedelta(minutes=duration_minutes)
    except OverflowError as error:
        raise HTTPException(
            422, "Interview end time exceeds the supported range"
        ) from error

    query = select(Interview.id).where(
        Interview.scheduled_by_id == interview.scheduled_by_id,
        Interview.status.in_(ACTIVE_INTERVIEWS),
        Interview.starts_at < ends_at,
        Interview.ends_at > starts_at,
    )
    if interview.id is not None:
        query = query.where(Interview.id != interview.id)
    if db.scalar(query.limit(1)) is not None:
        raise HTTPException(409, "Interview overlaps an existing booking")

    interview.starts_at = starts_at
    interview.ends_at = ends_at
    interview.duration_minutes = duration_minutes


def create_interview(
    db: Session, interview: Interview, starts_at: datetime, duration_minutes: int
) -> Interview:
    membership = db.get(Membership, (interview.employer_id, interview.scheduled_by_id))
    if membership is None:
        raise HTTPException(404, "Employer not found")
    if interview.task_id is not None:
        related_task = db.scalar(
            select(Task.id).where(
                Task.id == interview.task_id,
                Task.employer_id == interview.employer_id,
                Task.assignee_id == interview.scheduled_by_id,
            )
        )
        if related_task is None:
            raise HTTPException(404, "Related task not found")

    set_slot(db, interview, starts_at, duration_minutes)
    db.add(interview)
    db.flush()
    return interview


def reschedule(
    db: Session,
    interview: Interview,
    starts_at: datetime | None,
    duration_minutes: int | None,
) -> None:
    if interview.status is not InterviewStatus.SCHEDULED:
        raise HTTPException(409, "Only scheduled interviews can be rescheduled")
    set_slot(
        db,
        interview,
        starts_at if starts_at is not None else interview.starts_at,
        duration_minutes
        if duration_minutes is not None
        else interview.duration_minutes,
    )


def transition(db: Session, interview: Interview, action: InterviewAction) -> None:
    allowed, target = TRANSITIONS[action]
    if interview.status not in allowed:
        raise HTTPException(409, "Invalid interview status transition")
    if target is InterviewStatus.IN_PROGRESS:
        active = db.scalar(
            select(Interview.id)
            .where(
                Interview.scheduled_by_id == interview.scheduled_by_id,
                Interview.status == InterviewStatus.IN_PROGRESS,
            )
            .limit(1)
        )
        if active is not None:
            raise HTTPException(409, "Another interview session is in progress")

    interview.status = target
    db.flush()
