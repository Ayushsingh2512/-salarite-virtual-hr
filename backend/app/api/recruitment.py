from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import EmailStr, Field, StringConstraints
from sqlalchemy import or_, select

from app import recruitment as service
from app.api.interviews import InterviewView
from app.auth import CurrentUser, Employer
from app.core.schemas import (
    SQLITE_MAX_INT,
    Description,
    EntityID,
    Input,
    Name,
    Note,
    Output,
    Page,
    PageQuery,
    Pagination,
    Patch,
    PositiveID,
    Title,
    paginate,
)
from app.core.time import UTCTimestamp
from app.db import ReadDB, WriteDB
from app.interviews import interview_scope
from app.models import (
    Candidate,
    CandidateStage,
    CandidateStageHistory,
    EmploymentType,
    Interview,
    JobOpening,
    OpeningStatus,
)

router = APIRouter(tags=["recruitment"])
FilterID = Annotated[int, Field(gt=0, le=SQLITE_MAX_INT)]
Skills = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]
Phone = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)
]


class OpeningCreate(Input):
    title: Title
    department: Name
    description: Description
    employment_type: EmploymentType


class OpeningPatch(Patch):
    title: Title | None = None
    department: Name | None = None
    description: Description | None = None
    employment_type: EmploymentType | None = None


class OpeningView(Output):
    id: int
    employer_id: int
    title: str
    department: str
    description: str
    employment_type: EmploymentType
    status: OpeningStatus
    created_at: UTCTimestamp
    updated_at: UTCTimestamp


class OpeningDetail(OpeningView):
    stage_counts: dict[CandidateStage, int]


class OpeningFilters(Pagination):
    status: OpeningStatus | None = None


class CandidateCreate(Input):
    job_opening_id: PositiveID
    full_name: Name
    email: EmailStr
    phone: Phone | None = None
    experience: Name | None = None
    skills: Skills | None = None
    source: Name | None = None
    recruitment_notes: Note | None = None


class CandidatePatch(Patch):
    nullable_fields = frozenset(
        {"phone", "experience", "skills", "source", "recruitment_notes"}
    )

    full_name: Name | None = None
    email: EmailStr | None = None
    phone: Phone | None = None
    experience: Name | None = None
    skills: Skills | None = None
    source: Name | None = None
    recruitment_notes: Note | None = None


class CandidateView(Output):
    id: int
    job_opening_id: int
    employer_id: int
    job_title: str
    full_name: str
    email: EmailStr
    phone: str | None
    experience: str | None
    skills: str | None
    source: str | None
    recruitment_notes: str | None
    stage: CandidateStage
    created_by_id: int
    created_at: UTCTimestamp
    updated_at: UTCTimestamp


class CandidateDetail(CandidateView):
    allowed_stages: tuple[CandidateStage, ...]


class CandidateFilters(Pagination):
    job_opening_id: FilterID | None = None
    employer_id: FilterID | None = None
    stage: CandidateStage | None = None
    q: Title | None = None


class StageChange(Input):
    stage: CandidateStage
    note: Note | None = None


class StageHistoryView(Output):
    id: int
    candidate_id: int
    previous_stage: CandidateStage | None
    new_stage: CandidateStage
    changed_by_id: int
    note: str | None
    created_at: UTCTimestamp


@router.get("/job-openings")
def list_openings(
    user: CurrentUser, db: ReadDB, filters: Annotated[OpeningFilters, Query()]
) -> Page[OpeningView]:
    query = select(JobOpening).where(
        service.employer_scope(JobOpening.employer_id, user)
    )
    if filters.status is not None:
        query = query.where(JobOpening.status == filters.status)
    return paginate(
        db,
        query.order_by(JobOpening.updated_at.desc(), JobOpening.id.desc()),
        filters,
        OpeningView,
    )


@router.post("/job-openings", status_code=201)
def create_opening(data: OpeningCreate, user: Employer, db: WriteDB) -> OpeningView:
    opening = JobOpening(employer_id=user.id, **data.model_dump())
    db.add(opening)
    db.flush()
    return OpeningView.model_validate(opening)


@router.get("/job-openings/{opening_id}")
def opening_details(
    opening_id: EntityID, user: CurrentUser, db: ReadDB
) -> OpeningDetail:
    opening = service.get_opening(db, user, opening_id)
    return OpeningDetail(
        **OpeningView.model_validate(opening).model_dump(),
        stage_counts=service.stage_counts(db, Candidate.job_opening_id == opening.id),
    )


@router.patch("/job-openings/{opening_id}")
def edit_opening(
    opening_id: EntityID, data: OpeningPatch, user: Employer, db: WriteDB
) -> OpeningView:
    opening = service.get_opening(db, user, opening_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(opening, field, value)
    db.flush()
    return OpeningView.model_validate(opening)


@router.post("/job-openings/{opening_id}/close")
def close_opening(opening_id: EntityID, user: Employer, db: WriteDB) -> OpeningView:
    opening = service.get_opening(db, user, opening_id)
    opening.status = OpeningStatus.CLOSED
    db.flush()
    return OpeningView.model_validate(opening)


@router.get("/candidates")
def list_candidates(
    user: CurrentUser, db: ReadDB, filters: Annotated[CandidateFilters, Query()]
) -> Page[CandidateView]:
    query = select(Candidate).where(service.employer_scope(Candidate.employer_id, user))
    if filters.job_opening_id is not None:
        query = query.where(Candidate.job_opening_id == filters.job_opening_id)
    if filters.employer_id is not None:
        query = query.where(Candidate.employer_id == filters.employer_id)
    if filters.stage is not None:
        query = query.where(Candidate.stage == filters.stage)
    if filters.q is not None:
        query = query.where(
            or_(
                Candidate.full_name.icontains(filters.q, autoescape=True),
                Candidate.email.icontains(filters.q, autoescape=True),
                Candidate.opening.has(
                    JobOpening.title.icontains(filters.q, autoescape=True)
                ),
            )
        )
    return paginate(
        db,
        query.order_by(Candidate.updated_at.desc(), Candidate.id.desc()),
        filters,
        CandidateView,
    )


@router.post("/candidates", status_code=201)
def create_candidate(
    data: CandidateCreate, user: CurrentUser, db: WriteDB
) -> CandidateView:
    opening = service.get_opening(db, user, data.job_opening_id)
    candidate = Candidate(
        opening=opening,
        employer_id=opening.employer_id,
        created_by_id=user.id,
        **data.model_dump(),
    )
    service.register_candidate(db, opening, candidate)
    return CandidateView.model_validate(candidate)


@router.get("/candidates/{candidate_id}")
def candidate_details(
    candidate_id: EntityID, user: CurrentUser, db: ReadDB
) -> CandidateDetail:
    candidate = service.get_candidate(db, user, candidate_id)
    return CandidateDetail(
        **CandidateView.model_validate(candidate).model_dump(),
        allowed_stages=service.allowed_stages(candidate.stage, user.role),
    )


@router.patch("/candidates/{candidate_id}")
def edit_candidate(
    candidate_id: EntityID, data: CandidatePatch, user: CurrentUser, db: WriteDB
) -> CandidateView:
    candidate = service.get_candidate(db, user, candidate_id)
    changes = data.model_dump(exclude_unset=True)
    if data.email is not None:
        changes["email"] = service.check_email(
            db, candidate.job_opening_id, data.email, candidate.id
        )
    for field, value in changes.items():
        setattr(candidate, field, value)
    db.flush()
    return CandidateView.model_validate(candidate)


@router.post("/candidates/{candidate_id}/stage")
def update_stage(
    candidate_id: EntityID, data: StageChange, user: CurrentUser, db: WriteDB
) -> CandidateView:
    candidate = service.get_candidate(db, user, candidate_id)
    service.change_stage(db, candidate, user, data.stage, data.note)
    return CandidateView.model_validate(candidate)


@router.get("/candidates/{candidate_id}/history")
def candidate_history(
    candidate_id: EntityID, user: CurrentUser, db: ReadDB, page: PageQuery
) -> Page[StageHistoryView]:
    candidate = service.get_candidate(db, user, candidate_id)
    query = select(CandidateStageHistory).where(
        CandidateStageHistory.candidate_id == candidate.id
    )
    return paginate(
        db,
        query.order_by(
            CandidateStageHistory.created_at.desc(), CandidateStageHistory.id.desc()
        ),
        page,
        StageHistoryView,
    )


@router.get("/candidates/{candidate_id}/interviews")
def candidate_interviews(
    candidate_id: EntityID, user: CurrentUser, db: ReadDB, page: PageQuery
) -> Page[InterviewView]:
    candidate = service.get_candidate(db, user, candidate_id)
    query = select(Interview).where(
        interview_scope(user), Interview.candidate_id == candidate.id
    )
    return paginate(
        db,
        query.order_by(Interview.starts_at.desc(), Interview.id.desc()),
        page,
        InterviewView,
    )
