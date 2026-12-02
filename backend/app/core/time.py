from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, AwareDatetime


def store_utc(value: datetime) -> datetime:
    return value.astimezone(UTC).replace(tzinfo=None)


def utc_now() -> datetime:
    return store_utc(datetime.now(UTC))


def as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


UTCTimestamp = Annotated[datetime, AfterValidator(as_utc)]


def normalize_input(value: datetime) -> datetime:
    try:
        return value.astimezone(UTC)
    except OverflowError as error:
        raise ValueError("Timestamp exceeds the supported UTC range") from error


IncomingTimestamp = Annotated[AwareDatetime, AfterValidator(normalize_input)]
