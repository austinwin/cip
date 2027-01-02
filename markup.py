from typing import Literal
from uuid import UUID

from pydantic import Field, FiniteFloat

from core import Jsonb, audit, need, new, one, rows
from design import Strict


class Mark(Strict):
    kind: Literal[
        "pen",
        "highlight",
        "rectangle",
        "ellipse",
        "line",
        "leader",
        "callout",
        "label",
        "symbol",
        "cad",
        "dimension",
        "cloud",
    ]
    points: list[tuple[FiniteFloat, FiniteFloat]] = Field(
        min_length=1, max_length=12000
    )
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    size: FiniteFloat = Field(ge=0.2, le=120)
    rotation: Literal[0, 90, 180, 270]
    text: str = Field("", max_length=180)
    symbol: str = Field("", max_length=64)
    design_id: UUID | None = None
    design_version: int | None = None


def list_marks(c, p, s, f):
    return rows(
        c,
        """select m.id,m.page_id,m.geometry,m.version,m.author_id,a.display_name
           from pdf_markup m join app_user a on m.author_id=a.id
           where project_id=%s and submission_id=%s and file_id=%s and not removed order by created_at""",
        p,
        s,
        f,
    )


def update(c, p, actor, role, d):
    need(role in ("reviewer", "pm"))
    if d["action"] == "markup_visibility":
        row = one(
            c,
            """update pdf_markup set removed=%s,version=version+1
            where project_id=%s and id=%s and version=%s and (author_id=%s or %s)
            returning id,version""",
            d["removed"],
            p,
            d["id"],
            d["version"],
            actor,
            role == "pm",
        )
        need(
            row,
            "Markup changed or belongs to another reviewer. Refresh and try again.",
            409,
        )
        audit(c, p, actor, d["action"], markup=row["id"], removed=d["removed"])
        return row
    s, f, pg = d["submission_id"], d["file_id"], d["page_id"]
    page = one(
        c,
        """select pdf_view from pdf_page pg join package_file using(project_id,file_id)
             where project_id=%s and submission_id=%s and file_id=%s and pg.id=%s""",
        p,
        s,
        f,
        pg,
    )
    need(page, "Page unavailable", 422)
    m = Mark.model_validate(d["geometry"])
    x, y, r, t = page["pdf_view"]
    need(
        all(x <= a <= r and y <= b <= t for a, b in m.points),
        "Keep markup within the sheet",
        422,
    )
    if m.kind not in ("pen", "highlight"):
        need(
            len(m.points) == (1 if m.kind in ("label", "symbol") else 2),
            "Invalid geometry",
            422,
        )
    if m.kind in ("label", "callout", "dimension"):
        need(m.text.strip(), "Add annotation text", 422)
    if m.kind == "symbol":
        need(m.symbol, "Choose a symbol", 422)
    geometry = m.model_dump(mode="json", exclude_none=True)
    if m.kind in ("rectangle", "ellipse", "cloud", "cad"):
        need(all(a != b for a, b in zip(*m.points)), "Drag a larger box", 422)
    if d["action"] == "markup_edit":
        # An edit never changes the original author, target page or CAD snapshot.
        old = one(
            c,
            """select geometry,author_id from pdf_markup
               where project_id=%s and submission_id=%s and file_id=%s and page_id=%s
               and id=%s and version=%s and not removed and (author_id=%s or %s)
               for update""",
            p,
            s,
            f,
            pg,
            d["id"],
            d["version"],
            actor,
            role == "pm",
        )
        need(
            old, "Markup changed or is no longer editable. Refresh and try again.", 409
        )
        before = old["geometry"]
        need(m.kind == before["kind"], "Markup type cannot change", 422)
        if m.kind == "cad":
            for field in ("sheet", "design_id", "design_version"):
                geometry[field] = before[field]
        row = one(
            c,
            """update pdf_markup set geometry=%s,version=version+1
               where project_id=%s and id=%s returning id,page_id,author_id,version,geometry""",
            Jsonb(geometry),
            p,
            d["id"],
        )
        audit(
            c,
            p,
            actor,
            "markup_edit",
            markup=row["id"],
            page=pg,
            version=row["version"],
        )
        return row
    if m.kind == "cad":
        source = one(
            c,
            "select title,content from design_sheet where project_id=%s and id=%s and version=%s",
            p,
            m.design_id,
            m.design_version,
        )
        need(
            source and source["content"],
            "Choose a saved, non-empty drawing and refresh its version.",
            409,
        )
        geometry["sheet"] = source
    mid = new()
    c.execute(
        """insert into pdf_markup(project_id,id,submission_id,file_id,page_id,author_id,geometry)
           values(%s,%s,%s,%s,%s,%s,%s)""",
        (p, mid, s, f, pg, actor, Jsonb(geometry)),
    )
    audit(c, p, actor, "markup", markup=mid, page=pg, kind=m.kind)
    return dict(id=mid, page_id=pg, author_id=actor, version=1, geometry=geometry)
