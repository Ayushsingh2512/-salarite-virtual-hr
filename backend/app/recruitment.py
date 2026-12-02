from fastapi import HTTPException
from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import InstrumentedAttribute, Session

from app.core.time import utc_now
from app.models import (
    Candidate,
    CandidateStage,
    CandidateStageHistory,
    JobOpening,
    Membership,
    OpeningStatus,
    Role,
    User,
)

Stage = CandidateStage
FINAL = (Stage.SELECTED, Stage.REJECTED)
WORKFLOW = {
    Stage.APPLIED: (Stage.SCREENING,),
    Stage.SCREENING: (Stage.SHORTLISTED, Stage.APPLIED),
    Stage.SHORTLISTED: (Stage.INTERVIEWING, Stage.SCREENING),
    Stage.INTERVIEWING: (Stage.SHORTLISTED,),
}


def employer_scope(
    owner: InstrumentedAttribute[int], user: User
) -> ColumnElement[bool]:
    if user.role is Role.EMPLOYER:
        return owner == user.id
    return owner.in_(
        select(Membership.employer_id).where(Membership.virtual_hr_id == user.id)
    )


def get_opening(db: Session, user: User, opening_id: int) -> JobOpening:
    opening = db.scalar(
        select(JobOpening).where(
            JobOpening.id == opening_id, employer_scope(JobOpening.employer_id, user)
        )
    )
    if opening is None:
        raise HTTPException(404, "Job opening not found")
    return opening


def get_candidate(db: Session, user: User, candidate_id: int) -> Candidate:
    candidate = db.scalar(
        select(Candidate).where(
            Candidate.id == candidate_id, employer_scope(Candidate.employer_id, user)
        )
    )
    if candidate is None:
        raise HTTPException(404, "Candidate not found")
    return candidate


def check_email(
    db: Session, opening_id: int, email: str, skip_id: int | None = None
) -> str:
    normalized = email.casefold()
    existing = db.scalar(
        select(Candidate.id).where(
            Candidate.job_opening_id == opening_id, Candidate.email == normalized
        )
    )
    if existing is not None and existing != skip_id:
        raise HTTPException(
            409, "This email already has an application for this job opening"
        )
    return normalized


def register_candidate(db: Session, opening: JobOpening, candidate: Candidate) -> None:
    if opening.status is OpeningStatus.CLOSED:
        raise HTTPException(409, "This job opening is closed to new applications")
    candidate.email = check_email(db, opening.id, candidate.email)
    db.add(candidate)
    db.flush()
    record_stage(db, candidate, candidate.created_by_id, None, None)


def record_stage(
    db: Session,
    candidate: Candidate,
    actor_id: int,
    previous: CandidateStage | None,
    note: str | None,
) -> None:
    db.add(
        CandidateStageHistory(
            candidate_id=candidate.id,
            previous_stage=previous,
            new_stage=candidate.stage,
            changed_by_id=actor_id,
            note=note,
            created_at=candidate.updated_at,
        )
    )
    db.flush()


def allowed_stages(stage: CandidateStage, role: Role) -> tuple[CandidateStage, ...]:
    if stage in FINAL:
        return ()
    options = WORKFLOW[stage]
    if role is Role.EMPLOYER:
        if stage is Stage.INTERVIEWING:
            return (*options, Stage.SELECTED, Stage.REJECTED)
        return (*options, Stage.REJECTED)
    return options


def change_stage(
    db: Session,
    candidate: Candidate,
    user: User,
    target: CandidateStage,
    note: str | None,
) -> None:
    if target in FINAL and user.role is not Role.EMPLOYER:
        raise HTTPException(403, "Employers make final hiring decisions")
    if target not in allowed_stages(candidate.stage, user.role):
        raise HTTPException(409, "This recruitment stage transition is not allowed")
    if target in FINAL and not note:
        raise HTTPException(422, "Add a note for the final hiring decision")
    previous = candidate.stage
    candidate.stage = target
    candidate.updated_at = utc_now()
    record_stage(db, candidate, user.id, previous, note)


def stage_counts(
    db: Session, *conditions: ColumnElement[bool]
) -> dict[CandidateStage, int]:
    result = dict.fromkeys(CandidateStage, 0)
    for stage, count in db.execute(
        select(Candidate.stage, func.count())
        .where(*conditions)
        .group_by(Candidate.stage)
    ):
        result[stage] = count
    return result
