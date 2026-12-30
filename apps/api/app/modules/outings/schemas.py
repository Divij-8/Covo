from typing import Annotated, Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, Field, HttpUrl, StringConstraints, model_validator

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
Money = Annotated[int, Field(ge=0, le=10000000)]


class Stop(BaseModel):
    name: Name
    place_id: UUID | None = None
    day: int = Field(default=1, ge=1, le=90)


class Plan(BaseModel):
    title: Name
    kind: Literal["outing", "ride", "trip"] = "outing"
    stops: list[Stop] = Field(min_length=1, max_length=30)
    meeting: Text = ""
    start: AwareDatetime | None = None
    budget: Money | None = None
    notes: Text = ""
    link: HttpUrl | None = None
    state: Literal["idea", "planned", "completed"] = "idea"
    revision: int = 0

    @model_validator(mode="after")
    def check_schedule(self):
        if self.state != "idea" and not self.start:
            raise ValueError("Choose a start time")
        if any(a.day > b.day for a, b in zip(self.stops, self.stops[1:])):
            raise ValueError("Put stops in day order")
        return self


class Contribution(BaseModel):
    vote: bool | None = None
    rsvp: Literal["going", "maybe", "out"] | None = None
    availability: Text | None = None
    slots: list[AwareDatetime] | None = Field(default=None, max_length=4)
    limit: Money | None = None
    spent: Money | None = None
    memory: Text | None = None


class Mark(BaseModel):
    note: Text | None = None
    favorite: bool | None = None
    visited: bool | None = None


class ImageUpload(BaseModel):
    data: str = Field(max_length=4000000)
