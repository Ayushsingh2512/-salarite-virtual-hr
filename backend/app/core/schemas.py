from typing import Annotated, ClassVar, Self

from fastapi import Path, Query
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

SQLITE_MAX_INT = 2**63 - 1
PositiveID = Annotated[int, Field(gt=0, le=SQLITE_MAX_INT, strict=True)]
EntityID = Annotated[int, Path(gt=0, le=SQLITE_MAX_INT)]
Percent = Annotated[int, Field(ge=0, le=100, strict=True)]
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Title = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)
]
Description = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)
]
Note = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Patch(Input):
    nullable_fields: ClassVar[frozenset[str]] = frozenset()

    @model_validator(mode="after")
    def validate_changes(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update")
        for field in sorted(self.model_fields_set - self.nullable_fields):
            if getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class Output(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page[T](BaseModel):
    items: list[T]
    total: int
    limit: int
    offset: int


class Pagination(BaseModel):
    limit: int = Field(default=25, ge=1, le=100)
    offset: int = Field(default=0, ge=0, le=SQLITE_MAX_INT)


PageQuery = Annotated[Pagination, Query()]


def paginate[Row, Item: BaseModel](
    db: Session,
    statement: Select[tuple[Row]],
    page: Pagination,
    schema: type[Item],
) -> Page[Item]:
    total = db.scalar(
        select(func.count()).select_from(statement.order_by(None).subquery())
    )
    rows = db.scalars(statement.limit(page.limit).offset(page.offset))
    return Page[Item](
        items=[schema.model_validate(row) for row in rows],
        total=total or 0,
        limit=page.limit,
        offset=page.offset,
    )
