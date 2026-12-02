from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import ColumnElement, case, func, select

from app.api.interviews import InterviewView
from app.api.recruitment import StageHistoryView
from app.api.tasks import TaskUpdateView, TaskView
from app.auth import CurrentUser
from app.core.time import UTCTimestamp, utc_now
from app.db import ReadDB
from app.interviews import interview_scope
from app.models import (
    Candidate,
    CandidateStage,
    CandidateStageHistory,
    Interview,
    InterviewStatus,
    JobOpening,
    OpeningStatus,
    Priority,
    Role,
    Task,
    TaskStatus,
    TaskUpdate,
    User,
)
from app.recruitment import employer_scope, stage_counts
from app.tasks import ACTIVE_TASKS, task_scope

router = APIRouter(tags=["dashboard"])


class RecentTaskActivity(TaskUpdateView):
    task_title: str


class RecentCandidateActivity(StageHistoryView):
    candidate_name: str


class OverviewCandidate(BaseModel):
    id: int
    full_name: str
    job_title: str
    stage: CandidateStage
    updated_at: UTCTimestamp


class DecisionCandidate(OverviewCandidate):
    interview_completed: bool


class HRTaskActivity(RecentTaskActivity):
    author_name: str


class EmployerOverview(BaseModel):
    open_openings: int
    decision_candidates: list[DecisionCandidate]
    recent_hr_activity: list[HRTaskActivity]


class QueueTask(TaskView):
    overdue: bool


class HROverview(BaseModel):
    overdue_tasks: int
    task_queue: list[QueueTask]
    screening_candidates: list[OverviewCandidate]
    pending_feedback: int
    feedback_queue: list[InterviewView]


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
    employer_overview: EmployerOverview | None = None
    hr_overview: HROverview | None = None


def candidate_preview(candidate: Candidate, title: str) -> OverviewCandidate:
    return OverviewCandidate(
        id=candidate.id,
        full_name=candidate.full_name,
        job_title=title,
        stage=candidate.stage,
        updated_at=candidate.updated_at,
    )


def employer_overview(db: ReadDB, user: CurrentUser) -> EmployerOverview:
    open_openings = db.scalar(
        select(func.count())
        .select_from(JobOpening)
        .where(
            JobOpening.employer_id == user.id, JobOpening.status == OpeningStatus.OPEN
        )
    )
    completed = (
        select(Interview.id)
        .where(
            Interview.candidate_id == Candidate.id,
            Interview.employer_id == user.id,
            Interview.status == InterviewStatus.COMPLETED,
        )
        .exists()
    )
    candidates = db.execute(
        select(Candidate, JobOpening.title, completed)
        .join(JobOpening, JobOpening.id == Candidate.job_opening_id)
        .where(
            Candidate.employer_id == user.id,
            Candidate.stage == CandidateStage.INTERVIEWING,
        )
        .order_by(completed.desc(), Candidate.updated_at, Candidate.id)
        .limit(4)
    )
    activity = db.execute(
        select(TaskUpdate, Task.title, User.name)
        .join(Task, Task.id == TaskUpdate.task_id)
        .join(User, User.id == TaskUpdate.author_id)
        .where(task_scope(user), User.role == Role.VIRTUAL_HR)
        .order_by(TaskUpdate.created_at.desc(), TaskUpdate.id.desc())
        .limit(5)
    )
    return EmployerOverview(
        open_openings=open_openings or 0,
        decision_candidates=[
            DecisionCandidate(
                **candidate_preview(candidate, title).model_dump(),
                interview_completed=interview_completed,
            )
            for candidate, title, interview_completed in candidates
        ],
        recent_hr_activity=[
            HRTaskActivity(
                task_title=title,
                author_name=name,
                **TaskUpdateView.model_validate(item).model_dump(),
            )
            for item, title, name in activity
        ],
    )


def hr_overview(
    db: ReadDB, user: CurrentUser, now: datetime, recruitment_scope: ColumnElement[bool]
) -> HROverview:
    active = (task_scope(user), Task.status.in_(ACTIVE_TASKS))
    overdue = Task.due_at < now
    overdue_tasks = db.scalar(
        select(func.count()).select_from(Task).where(*active, overdue)
    )
    priority = case(
        (Task.priority == Priority.URGENT, 0),
        (Task.priority == Priority.HIGH, 1),
        (Task.priority == Priority.MEDIUM, 2),
        else_=3,
    )
    tasks = db.scalars(
        select(Task)
        .where(*active)
        .order_by(
            case((overdue, 0), else_=1),
            priority,
            Task.due_at.asc().nulls_last(),
            Task.id,
        )
        .limit(5)
    )
    candidates = db.execute(
        select(Candidate, JobOpening.title)
        .join(JobOpening, JobOpening.id == Candidate.job_opening_id)
        .where(
            recruitment_scope,
            Candidate.stage.in_((CandidateStage.APPLIED, CandidateStage.SCREENING)),
        )
        .order_by(Candidate.updated_at, Candidate.id)
        .limit(4)
    )
    feedback = select(Interview).where(
        interview_scope(user),
        Interview.status == InterviewStatus.COMPLETED,
        Interview.feedback.is_(None),
    )
    pending_feedback = db.scalar(select(func.count()).select_from(feedback.subquery()))
    interviews = db.scalars(
        feedback.order_by(Interview.updated_at, Interview.id).limit(4)
    )
    return HROverview(
        overdue_tasks=overdue_tasks or 0,
        task_queue=[
            QueueTask(
                **TaskView.model_validate(task).model_dump(),
                overdue=task.due_at is not None and task.due_at < now,
            )
            for task in tasks
        ],
        screening_candidates=[
            candidate_preview(candidate, title) for candidate, title in candidates
        ],
        pending_feedback=pending_feedback or 0,
        feedback_queue=[
            InterviewView.model_validate(interview) for interview in interviews
        ],
    )


@router.get("/dashboard/summary")
def dashboard_summary(user: CurrentUser, db: ReadDB) -> DashboardSummary:
    now = utc_now()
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
        Interview.starts_at >= now,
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
        employer_overview=employer_overview(db, user)
        if user.role is Role.EMPLOYER
        else None,
        hr_overview=hr_overview(db, user, now, recruitment_scope)
        if user.role is Role.VIRTUAL_HR
        else None,
    )
