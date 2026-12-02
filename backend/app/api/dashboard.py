from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import func, select

from app.api.interviews import InterviewView
from app.api.recruitment import StageHistoryView
from app.api.tasks import TaskUpdateView
from app.auth import CurrentUser
from app.core.time import utc_now
from app.db import ReadDB
from app.interviews import interview_scope
from app.models import (
    Candidate,
    CandidateStage,
    CandidateStageHistory,
    Interview,
    InterviewStatus,
    Role,
    Task,
    TaskStatus,
    TaskUpdate,
)
from app.recruitment import employer_scope, stage_counts
from app.tasks import task_scope

router = APIRouter(tags=["dashboard"])


class RecentTaskActivity(TaskUpdateView):
    task_title: str


class RecentCandidateActivity(StageHistoryView):
    candidate_name: str


class DashboardSummary(BaseModel):
    role: Role
    total_tasks: int
    pending_tasks: int
    in_progress_tasks: int
    completed_tasks: int
    cancelled_tasks: int
    upcoming_interviews: int
    next_interviews: list[InterviewView]
    recent_task_activity: list[RecentTaskActivity]
    candidate_counts: dict[CandidateStage, int]
    recent_candidate_activity: list[RecentCandidateActivity]


@router.get("/dashboard/summary")
def dashboard_summary(user: CurrentUser, db: ReadDB) -> DashboardSummary:
    recruitment_scope = employer_scope(Candidate.employer_id, user)
    candidate_activity = db.execute(
        select(CandidateStageHistory, Candidate.full_name)
        .join(Candidate, Candidate.id == CandidateStageHistory.candidate_id)
        .where(recruitment_scope)
        .order_by(
            CandidateStageHistory.created_at.desc(), CandidateStageHistory.id.desc()
        )
        .limit(5)
    )
    scope = task_scope(user)
    counts = {
        status: count
        for status, count in db.execute(
            select(Task.status, func.count()).where(scope).group_by(Task.status)
        )
    }
    upcoming = select(Interview).where(
        interview_scope(user),
        Interview.status == InterviewStatus.SCHEDULED,
        Interview.starts_at >= utc_now(),
    )
    interview_count = db.scalar(select(func.count()).select_from(upcoming.subquery()))
    next_interviews = db.scalars(
        upcoming.order_by(Interview.starts_at, Interview.id).limit(5)
    )
    activity = db.execute(
        select(TaskUpdate, Task.title)
        .join(Task, Task.id == TaskUpdate.task_id)
        .where(scope)
        .order_by(TaskUpdate.created_at.desc(), TaskUpdate.id.desc())
        .limit(10)
    )
    return DashboardSummary(
        role=user.role,
        total_tasks=sum(counts.values()),
        pending_tasks=counts.get(TaskStatus.PENDING, 0),
        in_progress_tasks=counts.get(TaskStatus.IN_PROGRESS, 0),
        completed_tasks=counts.get(TaskStatus.COMPLETED, 0),
        cancelled_tasks=counts.get(TaskStatus.CANCELLED, 0),
        upcoming_interviews=interview_count or 0,
        next_interviews=[
            InterviewView.model_validate(interview) for interview in next_interviews
        ],
        recent_task_activity=[
            RecentTaskActivity(
                task_title=title, **TaskUpdateView.model_validate(update).model_dump()
            )
            for update, title in activity
        ],
        candidate_counts=stage_counts(db, recruitment_scope),
        recent_candidate_activity=[
            RecentCandidateActivity(
                candidate_name=name,
                **StageHistoryView.model_validate(event).model_dump(),
            )
            for event, name in candidate_activity
        ],
    )
