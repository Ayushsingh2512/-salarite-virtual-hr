from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Candidate, EmploymentType, Interview, JobOpening, Task, User
from app.models import CandidateStage as Stage
from app.recruitment import change_stage, register_candidate

DEMO_OPENINGS = (
    (
        "Frontend Engineer",
        "Engineering",
        "Build the customer onboarding experience for a small SaaS team.",
        "Screen frontend applicants",
        "anika.rao@example.com",
    ),
    (
        "Product Designer",
        "Design",
        "Design practical merchant workflows for an early-stage platform.",
        "Shortlist product designers",
        "milan.das@example.com",
    ),
    (
        "Support Associate",
        "Customer Operations",
        "Support local businesses with product setup and day-to-day questions.",
        "Review support role applications",
        "tara.sen@example.com",
    ),
)

DEMO_CANDIDATES = (
    (
        ("Anika Rao", "anika.rao", "3 years · React", Stage.INTERVIEWING),
        ("Aarav Kulkarni", "aarav.kulkarni", "2 years · TypeScript", Stage.APPLIED),
        ("Meera Nair", "meera.nair", "4 years · UI engineering", Stage.SCREENING),
        ("Naman Bhatia", "naman.bhatia", "5 years · SaaS", Stage.SELECTED),
    ),
    (
        ("Milan Das", "milan.das", "3 years · Product design", Stage.INTERVIEWING),
        ("Jiya Patel", "jiya.patel", "1 year · UX research", Stage.APPLIED),
        ("Kabir Roy", "kabir.roy", "3 years · B2B design", Stage.SHORTLISTED),
        ("Vidya Menon", "vidya.menon", "2 years · UI design", Stage.REJECTED),
    ),
    (
        ("Tara Sen", "tara.sen", "2 years · Customer support", Stage.INTERVIEWING),
        ("Ishan Bedi", "ishan.bedi", "1 year · Helpdesk", Stage.SCREENING),
        ("Kavya Shah", "kavya.shah", "3 years · Account support", Stage.SHORTLISTED),
        ("Neel Dutta", "neel.dutta", "2 years · Operations", Stage.REJECTED),
    ),
)

STEPS = (
    Stage.APPLIED,
    Stage.SCREENING,
    Stage.SHORTLISTED,
    Stage.INTERVIEWING,
    Stage.SELECTED,
)


def daytime_ist(now: datetime, day: int) -> datetime:
    # Persist naive UTC, matching the rest of the database.
    offset = timedelta(hours=5, minutes=30)
    local = now + offset + timedelta(days=day)
    return local.replace(hour=11, minute=0, second=0, microsecond=0) - offset


def seed_recruitment(db: Session, employer: User, hr: User) -> None:
    for (title, department, description, task_title, interview_email), samples in zip(
        DEMO_OPENINGS, DEMO_CANDIDATES, strict=True
    ):
        opening = JobOpening(
            employer_id=employer.id,
            title=title,
            department=department,
            description=description,
            employment_type=EmploymentType.FULL_TIME,
        )
        db.add(opening)
        db.flush()
        for name, email, experience, target in samples:
            candidate = Candidate(
                employer_id=employer.id,
                job_opening_id=opening.id,
                full_name=name,
                email=f"{email}@example.com",
                experience=experience,
                source="Demo referral",
                created_by_id=hr.id,
            )
            register_candidate(db, opening, candidate)
            stages = (
                (Stage.SCREENING, Stage.REJECTED)
                if target is Stage.REJECTED
                else STEPS[1 : STEPS.index(target) + 1]
            )
            for stage in stages:
                actor = employer if stage in (Stage.SELECTED, Stage.REJECTED) else hr
                note = {
                    Stage.SCREENING: "Reviewed the application against the rubric.",
                    Stage.SHORTLISTED: "Experience matches the core hiring criteria.",
                    Stage.INTERVIEWING: "Advance to a structured introduction.",
                    Stage.SELECTED: "Portfolio and interview met the hiring rubric.",
                    Stage.REJECTED: "This opening needs more specialty experience.",
                }[stage]
                change_stage(db, candidate, actor, stage, note)
            if candidate.email == interview_email:
                interview = db.scalar(
                    select(Interview)
                    .where(
                        Interview.employer_id == employer.id,
                        Interview.scheduled_by_id == hr.id,
                        Interview.candidate_email == candidate.email,
                        Interview.candidate_name == name,
                        Interview.job_title == title,
                        Interview.candidate_id.is_(None),
                    )
                    .order_by(Interview.id)
                    .limit(1)
                )
                if interview is not None:
                    interview.candidate_id = candidate.id
        task = db.scalar(
            select(Task)
            .where(
                Task.employer_id == employer.id,
                Task.assignee_id == hr.id,
                Task.title == task_title,
                Task.job_opening_id.is_(None),
            )
            .order_by(Task.id)
            .limit(1)
        )
        if task is not None:
            task.job_opening_id = opening.id
