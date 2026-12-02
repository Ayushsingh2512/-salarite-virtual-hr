from typing import Annotated, Self

from fastapi import APIRouter, HTTPException, Query
from pydantic import EmailStr, Field, model_validator
from sqlalchemy import select

from app import interviews as service
from app import recruitment
from app.auth import CurrentUser, VirtualHR
from app.core.schemas import (
    EntityID,
    Input,
    Name,
    Note,
    Output,
    Page,
    Pagination,
    Patch,
    PositiveID,
    Title,
    paginate,
)
from app.core.time import IncomingTimestamp, UTCTimestamp, store_utc
from app.db import ReadDB, WriteDB
from app.interviews import InterviewAction
from app.models import CandidateStage, Interview, InterviewMode, InterviewStatus, Task

router = APIRouter(prefix="/interviews", tags=["interviews"])

Duration = Annotated[int, Field(ge=1, le=480, strict=True)]


class InterviewCreate(Input):
    employer_id: PositiveID
    task_id: PositiveID | None = None
    candidate_id: PositiveID | None = None
    candidate_name: Name | None = None
    candidate_email: EmailStr | None = None
    job_title: Title | None = None
    starts_at: IncomingTimestamp
    duration_minutes: Duration
    mode: InterviewMode

    @model_validator(mode="after")
    def require_candidate_details(self) -> Self:
        if self.candidate_id is None and not (
            self.candidate_name and self.candidate_email and self.job_title
        ):
            raise ValueError(
                "Provide a candidate or enter their name, email, and job title"
            )
        return self


class InterviewFeedback(Input):
    feedback: Note


class InterviewPatch(Patch):
    starts_at: IncomingTimestamp | None = None
    duration_minutes: Duration | None = None
    mode: InterviewMode | None = None


class InterviewFilters(Pagination):
    status: InterviewStatus | None = None


class InterviewView(Output):
    id: int
    employer_id: int
    scheduled_by_id: int
    task_id: int | None
    candidate_id: int | None
    feedback: str | None
    candidate_name: str
    candidate_email: EmailStr
    job_title: str
    starts_at: UTCTimestamp
    ends_at: UTCTimestamp
    duration_minutes: int
    mode: InterviewMode
    status: InterviewStatus
    created_at: UTCTimestamp
    updated_at: UTCTimestamp


@router.post("", status_code=201)
def create_interview(
    data: InterviewCreate, user: VirtualHR, db: WriteDB
) -> InterviewView:
    candidate = None
    name, email, title = data.candidate_name, data.candidate_email, data.job_title
    if data.candidate_id is not None:
        candidate = recruitment.get_candidate(db, user, data.candidate_id)
        if candidate.employer_id != data.employer_id:
            raise HTTPException(404, "Candidate not found for this employer")
        if candidate.stage not in (
            CandidateStage.SHORTLISTED,
            CandidateStage.INTERVIEWING,
        ):
            raise HTTPException(409, "Shortlist the candidate before scheduling")
        if data.task_id is not None:
            task = db.get(Task, data.task_id)
            if (
                task
                and task.employer_id == data.employer_id
                and task.assignee_id == user.id
            ):
                if task.job_opening_id not in (None, candidate.job_opening_id):
                    raise HTTPException(409, "The task belongs to another job opening")
        name, email, title = candidate.full_name, candidate.email, candidate.job_title
    interview = Interview(
        employer_id=data.employer_id,
        scheduled_by_id=user.id,
        task_id=data.task_id,
        candidate_id=data.candidate_id,
        candidate_name=name,
        candidate_email=email,
        job_title=title,
        mode=data.mode,
    )
    service.create_interview(
        db, interview, store_utc(data.starts_at), data.duration_minutes
    )
    if candidate is not None and candidate.stage is CandidateStage.SHORTLISTED:
        recruitment.change_stage(
            db, candidate, user, CandidateStage.INTERVIEWING, "Interview scheduled."
        )
    return InterviewView.model_validate(interview)


@router.patch("/{interview_id}/feedback")
def save_feedback(
    interview_id: EntityID, data: InterviewFeedback, user: VirtualHR, db: WriteDB
) -> InterviewView:
    interview = service.get_interview(db, user, interview_id)
    if interview.status is not InterviewStatus.COMPLETED:
        raise HTTPException(409, "Complete the interview before recording feedback")
    interview.feedback = data.feedback
    db.flush()
    return InterviewView.model_validate(interview)


@router.get("")
def list_interviews(
    user: CurrentUser, db: ReadDB, filters: Annotated[InterviewFilters, Query()]
) -> Page[InterviewView]:
    statement = select(Interview).where(service.interview_scope(user))
    if filters.status is not None:
        statement = statement.where(Interview.status == filters.status)
    return paginate(
        db,
        statement.order_by(Interview.starts_at, Interview.id),
        filters,
        InterviewView,
    )


@router.get("/{interview_id}")
def details(interview_id: EntityID, user: CurrentUser, db: ReadDB) -> InterviewView:
    return InterviewView.model_validate(service.get_interview(db, user, interview_id))


@router.patch("/{interview_id}")
def reschedule(
    interview_id: EntityID, data: InterviewPatch, user: VirtualHR, db: WriteDB
) -> InterviewView:
    interview = service.get_interview(db, user, interview_id)
    service.reschedule(
        db,
        interview,
        store_utc(data.starts_at) if data.starts_at is not None else None,
        data.duration_minutes,
    )
    if data.mode is not None:
        interview.mode = data.mode
    db.flush()
    return InterviewView.model_validate(interview)


@router.post("/{interview_id}/{action}")
def session_action(
    interview_id: EntityID, action: InterviewAction, user: VirtualHR, db: WriteDB
) -> InterviewView:
    interview = service.get_interview(db, user, interview_id)
    service.transition(db, interview, action)
    return InterviewView.model_validate(interview)
