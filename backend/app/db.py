import sqlite3
from collections.abc import Iterator
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import URL, Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.models import Base

BUSY_TIMEOUT_MS = 5_000
SCHEMA_VERSION = 2


def make_engine(path: Path) -> Engine:
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        URL.create("sqlite+pysqlite", database=str(path)),
        connect_args={"autocommit": sqlite3.LEGACY_TRANSACTION_CONTROL},
        hide_parameters=True,
    )
    event.listen(engine, "connect", configure_connection)
    return engine


def configure_connection(connection: sqlite3.Connection, _: object) -> None:
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute(f"PRAGMA busy_timeout = {BUSY_TIMEOUT_MS}")


def initialize_schema(engine: Engine) -> None:
    with engine.begin() as connection:
        connection.exec_driver_sql("BEGIN IMMEDIATE")
        version = connection.exec_driver_sql("PRAGMA user_version").scalar_one()
        if version == 0:
            Base.metadata.create_all(connection)
            connection.exec_driver_sql(f"PRAGMA user_version = {SCHEMA_VERSION}")
        elif version == 1:
            # Nullable references preserve existing rows.
            for table in ("job_openings", "candidates", "candidate_stage_history"):
                Base.metadata.tables[table].create(connection)
            connection.exec_driver_sql(
                "ALTER TABLE tasks ADD COLUMN job_opening_id INTEGER "
                "REFERENCES job_openings(id)"
            )
            connection.exec_driver_sql(
                "ALTER TABLE interviews ADD COLUMN candidate_id INTEGER "
                "REFERENCES candidates(id)"
            )
            connection.exec_driver_sql(
                "ALTER TABLE interviews ADD COLUMN feedback TEXT"
            )
            connection.exec_driver_sql(
                "CREATE INDEX ix_tasks_job_opening ON tasks(job_opening_id)"
            )
            connection.exec_driver_sql(
                "CREATE INDEX ix_interviews_candidate "
                "ON interviews(candidate_id, starts_at)"
            )
            connection.exec_driver_sql("PRAGMA user_version = 2")
        elif version != SCHEMA_VERSION:
            raise RuntimeError(f"Unsupported database schema version {version}")


def session_factory(request: Request) -> sessionmaker[Session]:
    factory: sessionmaker[Session] = request.app.state.session_factory
    return factory


def read_session(request: Request) -> Iterator[Session]:
    with session_factory(request)() as session:
        if request.method in {"GET", "HEAD"}:
            session.connection().exec_driver_sql("BEGIN")
        yield session


def write_session(request: Request) -> Iterator[Session]:
    with session_factory(request).begin() as session:
        session.connection().exec_driver_sql("BEGIN IMMEDIATE")
        yield session


ReadDB = Annotated[Session, Depends(read_session, scope="function")]
WriteDB = Annotated[Session, Depends(write_session, scope="function")]
