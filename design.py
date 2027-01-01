"""Editable project drawings are separate from sealed submission files."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

from core import Jsonb, audit, need, one, rows

Coord = Annotated[FiniteFloat, Field(ge=-100000, le=100000)]
Identifier = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,64}$")]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Terminal(Strict):
    id: Identifier
    port: Literal[0, 1, 2, 3]


class Entity(Strict):
    id: Identifier
    kind: Literal["symbol", "wire", "line", "box", "circle", "text", "dimension"]
    x: Coord
    y: Coord
    x2: Coord | None = None
    y2: Coord | None = None
    symbol: Identifier | None = None
    label: str = Field("", max_length=180)
    rotation: Literal[0, 90, 180, 270] = 0
    layer: Literal["Power", "Control", "Notes", "Geometry"]
    a: Terminal | None = None
    b: Terminal | None = None
    bend: bool = False


class Sheet(Strict):
    id: UUID
    title: str = Field(min_length=1, max_length=96)
    version: int = Field(ge=0)
    entities: list[Entity] = Field(max_length=2500)


def allow(role):
    need(
        role in ("pm", "reviewer"),
        "Only project managers and reviewers can access design sheets.",
    )


def index(c, p, role):
    allow(role)
    return rows(
        c,
        "select id,title,version,updated_at from design_sheet where project_id=%s order by updated_at desc",
        p,
    )


def get(c, p, role, sheet):
    allow(role)
    row = one(
        c,
        "select id,title,version,content as entities from design_sheet where project_id=%s and id=%s",
        p,
        sheet,
    )
    need(row, "Sheet unavailable", 404)
    return row


def save(c, p, u, role, s):
    allow(role)
    title = s.title.strip()
    ids = {e.id: e for e in s.entities}
    need(
        title and len(ids) == len(s.entities), "Check sheet title and entity IDs.", 422
    )
    for e in s.entities:
        if e.kind == "symbol":
            need(e.symbol, "Select a component.", 422)
        elif e.kind != "text":
            need(e.x2 is not None and e.y2 is not None, "Missing end point.", 422)
        for link in (e.a, e.b):
            if link:
                need(
                    e.kind == "wire"
                    and link.id in ids
                    and ids[link.id].kind == "symbol",
                    "Invalid terminal reference.",
                    422,
                )
    data = Jsonb([e.model_dump(exclude_none=True) for e in s.entities])
    if not s.version:
        result = one(
            c,
            """insert into design_sheet(project_id,id,title,version,content,updated_by)
        values(%s,%s,%s,1,%s,%s) on conflict do nothing returning version""",
            p,
            s.id,
            title,
            data,
            u,
        )
    else:
        result = one(
            c,
            """update design_sheet set title=%s,content=%s,version=version+1,updated_by=%s,updated_at=now()
        where project_id=%s and id=%s and version=%s returning version""",
            title,
            data,
            u,
            p,
            s.id,
            s.version,
        )
    need(
        result, "This sheet changed elsewhere. Save a copy to keep both versions.", 409
    )
    audit(c, p, u, "design", sheet=s.id, title=title, version=result["version"])
    return result
