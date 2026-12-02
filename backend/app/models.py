from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.core.time import utc_now


class Role(StrEnum):
    EMPLOYER = "employer"
    VIRTUAL_HR = "virtual_hr"


class TaskStatus(StrEnum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class Priority(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class InterviewStatus(StrEnum):
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class InterviewMode(StrEnum):
    VOICE = "voice"
    VIDEO = "video"
    CHAT = "chat"


class OpeningStatus(StrEnum):
    OPEN = "open"
    CLOSED = "closed"


class EmploymentType(StrEnum):
    FULL_TIME = "full_time"
    PART_TIME = "part_time"
    CONTRACT = "contract"
    INTERNSHIP = "internship"


class CandidateStage(StrEnum):
    APPLIED = "applied"
    SCREENING = "screening"
    SHORTLISTED = "shortlisted"
    INTERVIEWING = "interviewing"
    SELECTED = "selected"
    REJECTED = "rejected"


class Base(DeclarativeBase):
    type_annotation_map = {
        Role: Enum(Role, values_callable=list, create_constraint=True),
        TaskStatus: Enum(TaskStatus, values_callable=list, create_constraint=True),
        Priority: Enum(Priority, values_callable=list, create_constraint=True),
        OpeningStatus: Enum(
            OpeningStatus, values_callable=list, create_constraint=True
        ),
        EmploymentType: Enum(
            EmploymentType, values_callable=list, create_constraint=True
        ),
        CandidateStage: Enum(
            CandidateStage, values_callable=list, create_constraint=True
        ),
        InterviewStatus: Enum(
            InterviewStatus, values_callable=list, create_constraint=True
        ),
        InterviewMode: Enum(
            InterviewMode, values_callable=list, create_constraint=True
        ),
    }


class Timestamps:
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now, onupdate=utc_now
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role]
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class Membership(Base):
    __tablename__ = "employer_hr_memberships"
    __table_args__ = (
        Index("ix_memberships_virtual_hr", "virtual_hr_id", "employer_id"),
    )

    employer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    virtual_hr_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)


class JobOpening(Timestamps, Base):
    __tablename__ = "job_openings"
    __table_args__ = (
        UniqueConstraint("id", "employer_id"),
        Index("ix_openings_employer_status", "employer_id", "status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(160))
    department: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text)
    employment_type: Mapped[EmploymentType]
    status: Mapped[OpeningStatus] = mapped_column(default=OpeningStatus.OPEN)


class Candidate(Timestamps, Base):
    __tablename__ = "candidates"
    __table_args__ = (
        ForeignKeyConstraint(
            ["job_opening_id", "employer_id"],
            ["job_openings.id", "job_openings.employer_id"],
        ),
        UniqueConstraint("job_opening_id", "email"),
        Index("ix_candidates_employer_stage", "employer_id", "stage"),
        Index("ix_candidates_opening_stage", "job_opening_id", "stage"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employer_id: Mapped[int]
    job_opening_id: Mapped[int]
    full_name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254))
    phone: Mapped[str | None] = mapped_column(String(32))
    experience: Mapped[str | None] = mapped_column(String(120))
    skills: Mapped[str | None] = mapped_column(String(500))
    source: Mapped[str | None] = mapped_column(String(120))
    recruitment_notes: Mapped[str | None] = mapped_column(Text)
    stage: Mapped[CandidateStage] = mapped_column(default=CandidateStage.APPLIED)
    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    opening: Mapped[JobOpening] = relationship(lazy="joined")

    @property
    def job_title(self) -> str:
        return self.opening.title


class CandidateStageHistory(Base):
    __tablename__ = "candidate_stage_history"
    __table_args__ = (
        Index("ix_candidate_history_time", "candidate_id", "created_at", "id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    candidate_id: Mapped[int] = mapped_column(ForeignKey("candidates.id"))
    previous_stage: Mapped[CandidateStage | None]
    new_stage: Mapped[CandidateStage]
    changed_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class Task(Timestamps, Base):
    __tablename__ = "tasks"
    __table_args__ = (
        ForeignKeyConstraint(
            ["employer_id", "assignee_id"],
            [
                "employer_hr_memberships.employer_id",
                "employer_hr_memberships.virtual_hr_id",
            ],
        ),
        UniqueConstraint("id", "employer_id", "assignee_id"),
        CheckConstraint("progress BETWEEN 0 AND 100", name="ck_task_progress"),
        CheckConstraint("status != 'pending' OR progress = 0", name="ck_task_pending"),
        CheckConstraint(
            "status != 'completed' OR progress = 100", name="ck_task_completed"
        ),
        Index("ix_tasks_employer_updated", "employer_id", "updated_at"),
        Index("ix_tasks_assignee_updated", "assignee_id", "updated_at"),
        Index("ix_tasks_job_opening", "job_opening_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text)
    employer_id: Mapped[int]
    assignee_id: Mapped[int]
    job_opening_id: Mapped[int | None] = mapped_column(ForeignKey("job_openings.id"))
    priority: Mapped[Priority]
    status: Mapped[TaskStatus] = mapped_column(default=TaskStatus.PENDING)
    progress: Mapped[int] = mapped_column(default=0)
    due_at: Mapped[datetime | None] = mapped_column(DateTime)


class TaskUpdate(Base):
    __tablename__ = "task_updates"
    __table_args__ = (
        CheckConstraint("progress BETWEEN 0 AND 100", name="ck_task_update_progress"),
        CheckConstraint(
            "previous_progress IS NULL OR previous_progress BETWEEN 0 AND 100",
            name="ck_task_update_previous_progress",
        ),
        Index("ix_task_updates_task_time", "task_id", "created_at", "id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id"))
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    previous_status: Mapped[TaskStatus | None]
    previous_progress: Mapped[int | None]
    status: Mapped[TaskStatus]
    progress: Mapped[int]
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class Interview(Timestamps, Base):
    __tablename__ = "interviews"
    __table_args__ = (
        ForeignKeyConstraint(
            ["employer_id", "scheduled_by_id"],
            [
                "employer_hr_memberships.employer_id",
                "employer_hr_memberships.virtual_hr_id",
            ],
        ),
        ForeignKeyConstraint(
            ["task_id", "employer_id", "scheduled_by_id"],
            ["tasks.id", "tasks.employer_id", "tasks.assignee_id"],
        ),
        CheckConstraint(
            "duration_minutes BETWEEN 1 AND 480", name="ck_interview_duration"
        ),
        CheckConstraint("ends_at > starts_at", name="ck_interview_window"),
        Index("ix_interviews_scheduler_start", "scheduled_by_id", "starts_at"),
        Index("ix_interviews_employer_start", "employer_id", "starts_at"),
        Index("ix_interviews_task", "task_id"),
        Index("ix_interviews_candidate", "candidate_id", "starts_at"),
        Index(
            "uq_interview_scheduler_in_progress",
            "scheduled_by_id",
            unique=True,
            sqlite_where=text("status = 'in_progress'"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employer_id: Mapped[int]
    scheduled_by_id: Mapped[int]
    task_id: Mapped[int | None]
    candidate_id: Mapped[int | None] = mapped_column(ForeignKey("candidates.id"))
    feedback: Mapped[str | None] = mapped_column(Text)
    candidate_name: Mapped[str] = mapped_column(String(120))
    candidate_email: Mapped[str] = mapped_column(String(254))
    job_title: Mapped[str] = mapped_column(String(160))
    starts_at: Mapped[datetime] = mapped_column(DateTime)
    ends_at: Mapped[datetime] = mapped_column(DateTime)
    duration_minutes: Mapped[int]
    mode: Mapped[InterviewMode]
    status: Mapped[InterviewStatus] = mapped_column(default=InterviewStatus.SCHEDULED)


class DemoSeed(Base):
    __tablename__ = "demo_seeds"

    version: Mapped[int] = mapped_column(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
