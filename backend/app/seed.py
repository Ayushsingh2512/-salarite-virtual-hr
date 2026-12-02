from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.auth import hash_password
from app.core.config import Settings
from app.core.time import utc_now
from app.db import initialize_schema, make_engine
from app.interviews import create_interview
from app.models import (
    DemoSeed,
    Interview,
    InterviewMode,
    Membership,
    Priority,
    Role,
    Task,
    TaskStatus,
    User,
)
from app.seed_recruitment import daytime_ist, seed_recruitment
from app.tasks import cancel_task, create_task, update_progress

DEMO_VERSION = 1
ATS_DEMO_VERSION = 2


def seed_demo(settings: Settings) -> bool:
    engine = make_engine(settings.sqlite_path)
    try:
        initialize_schema(engine)
        with sessionmaker(engine).begin() as db:
            db.connection().exec_driver_sql("BEGIN IMMEDIATE")
            if db.get(DemoSeed, ATS_DEMO_VERSION) is not None:
                return False

            employer_email = settings.demo_employer_email.casefold()
            hr_email = settings.demo_hr_email.casefold()
            if db.get(DemoSeed, DEMO_VERSION) is not None:
                employer = db.scalar(
                    select(User).where(
                        User.email == employer_email, User.role == Role.EMPLOYER
                    )
                )
                hr = db.scalar(
                    select(User).where(
                        User.email == hr_email, User.role == Role.VIRTUAL_HR
                    )
                )
                if (
                    employer is None
                    or hr is None
                    or db.get(Membership, (employer.id, hr.id)) is None
                ):
                    raise ValueError(
                        "Use the original demo emails to extend existing seed data"
                    )
                seed_recruitment(db, employer, hr)
                db.add(DemoSeed(version=ATS_DEMO_VERSION))
                return True
            if employer_email == hr_email:
                raise ValueError("Demo accounts require distinct emails")
            if (
                db.scalar(
                    select(User.id).where(User.email.in_([employer_email, hr_email]))
                )
                is not None
            ):
                raise ValueError("A demo email already belongs to an existing account")

            employer_password = settings.demo_employer_password
            hr_password = settings.demo_hr_password
            if employer_password is None or hr_password is None:
                raise ValueError("Set DEMO_EMPLOYER_PASSWORD and DEMO_HR_PASSWORD")
            passwords = [
                employer_password.get_secret_value(),
                hr_password.get_secret_value(),
            ]
            if any(not 12 <= len(password) <= 128 for password in passwords):
                raise ValueError("Demo passwords must be 12 to 128 characters")

            employer = User(
                name="Rhea Sharma",
                email=employer_email,
                password_hash=hash_password(passwords[0]),
                role=Role.EMPLOYER,
            )
            hr = User(
                name="Dev Mehta",
                email=hr_email,
                password_hash=hash_password(passwords[1]),
                role=Role.VIRTUAL_HR,
            )
            db.add_all([employer, hr])
            db.flush()
            db.add(Membership(employer_id=employer.id, virtual_hr_id=hr.id))
            db.flush()

            now = utc_now()
            samples = (
                (
                    "Screen frontend applicants",
                    "Review portfolios against the React skills rubric.",
                    Priority.HIGH,
                ),
                (
                    "Shortlist product designers",
                    "Select candidates for the portfolio round.",
                    Priority.URGENT,
                ),
                (
                    "Review support role applications",
                    "Check written exercises and submit a shortlist.",
                    Priority.MEDIUM,
                ),
                (
                    "Prepare campus hiring outreach",
                    "Draft a schedule for campus recruiting.",
                    Priority.LOW,
                ),
            )
            tasks = [
                create_task(
                    db,
                    Task(
                        title=title,
                        description=description,
                        employer_id=employer.id,
                        assignee_id=hr.id,
                        priority=priority,
                        due_at=now + timedelta(days=days),
                    ),
                )
                for days, (title, description, priority) in enumerate(samples, start=2)
            ]
            update_progress(
                db,
                tasks[1],
                hr.id,
                status=TaskStatus.IN_PROGRESS,
                progress=40,
                note="Reviewed four portfolios and flagged two for follow-up.",
            )
            update_progress(
                db,
                tasks[2],
                hr.id,
                status=TaskStatus.IN_PROGRESS,
                progress=25,
                note="Reviewed the first set of written exercises.",
            )
            update_progress(
                db,
                tasks[2],
                hr.id,
                status=TaskStatus.COMPLETED,
                progress=100,
                note="Submitted a shortlist of three candidates.",
            )
            cancel_task(db, tasks[3], employer.id)

            interviews = (
                (
                    "Anika Rao",
                    "anika.rao@example.com",
                    "Frontend Engineer",
                    InterviewMode.VOICE,
                ),
                (
                    "Milan Das",
                    "milan.das@example.com",
                    "Product Designer",
                    InterviewMode.VIDEO,
                ),
                (
                    "Tara Sen",
                    "tara.sen@example.com",
                    "Support Associate",
                    InterviewMode.CHAT,
                ),
            )
            for day, (name, email, title, mode) in enumerate(interviews, start=1):
                create_interview(
                    db,
                    Interview(
                        employer_id=employer.id,
                        scheduled_by_id=hr.id,
                        task_id=tasks[day - 1].id,
                        candidate_name=name,
                        candidate_email=email,
                        job_title=title,
                        mode=mode,
                    ),
                    daytime_ist(now, day),
                    30,
                )
            db.add(DemoSeed(version=DEMO_VERSION))
            seed_recruitment(db, employer, hr)
            db.add(DemoSeed(version=ATS_DEMO_VERSION))
            return True
    finally:
        engine.dispose()


def main() -> None:
    try:
        created = seed_demo(Settings())
    except ValueError as error:
        raise SystemExit(str(error)) from None
    print("Demo data created." if created else "Demo data already present.")


if __name__ == "__main__":
    main()
