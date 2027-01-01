"""Snapshot-based workbook handoff. Column letters follow the starter specification."""

from collections import Counter
from io import BytesIO
from zipfile import ZipFile
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.utils import get_column_letter
from core import new, one, rows, need, upload, Jsonb, audit
from issues import issue
from fastapi import HTTPException
from fastapi.responses import Response

headers = "Stage|No.|Reviewer|Area|Document|Sheets|Revised|Comment|Site|Responsible|Action|Response|Responder|Resolution|Meeting|Final response|Verified|Final action".split(
    "|"
)


def safe_book(stream):
    try:
        with ZipFile(stream) as archive:
            need(
                sum(f.file_size for f in archive.infolist()) < 32 << 20,
                "Workbook too large",
                413,
            )
        stream.seek(0)
        book = load_workbook(stream, keep_links=False)
        need(
            book.active.max_row <= 5000 and book.active.max_column <= 100,
            "Workbook exceeds limits",
            422,
        )
        return book
    except HTTPException:
        raise
    except Exception:
        need(False, "Invalid workbook", 422)


def batch(c, p, u, s, buf, direction, parent=None):
    b = new()
    f = upload(c, p, u, s, None, "review.xlsx", buf, "xlsx")
    c.execute(
        "insert into exchange_batch values(%s,%s,%s,%s,%s,%s,%s,default)",
        (p, b, s, f, direction, parent, u),
    )
    return b


def export(c, p, u, s, template):
    from copy import copy

    book = safe_book(template) if template else Workbook()
    ws = book.active
    ws.title = "Sheet1"
    sub = one(
        c,
        "select title,stage,revision from project join submission on project.id=project_id where project_id=%s and submission.id=%s",
        p,
        s,
    )
    need(sub)
    items = rows(
        c,
        """select i.*,a.display_name reviewer,b.display_name responsible,stage,revision from issue i join app_user a on a.id=author_id
 left join app_user b on b.id=assigned_to join submission sub on sub.project_id=i.project_id and sub.id=i.origin_id where i.project_id=%s and status<>'draft' order by number""",
        p,
    )
    if not template:
        ws.merge_cells("B3:S3")
        ws["B3"] = "ReviewDesk   /   " + sub["title"]
        ws["B3"].font = Font(size=18, bold=True, color="193454")
        ws.freeze_panes = "D11"
        for j, h in enumerate(headers, 2):
            cell = ws.cell(10, j, h)
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="234574")
            ws.column_dimensions[get_column_letter(j)].width = (
                46 if j in (9, 13, 17) else 22
            )
        ws.cell(
            max(36, 12 + len(items)), 2, "Legend · A Accept    C Clarify    D Disagree"
        )
    else:
        legend = next(
            (
                row[0].row
                for row in ws.iter_rows(min_row=11)
                if any("legend" in str(cell.value).lower() for cell in row)
            ),
            None,
        )
        need(
            legend and legend >= 12 + len(items),
            "Template needs a Legend row with room for the register and a blank row.",
            422,
        )
        for r in range(11, legend):
            for j in range(2, 20):
                ws.cell(r, j).value = None
    records = []
    for r, i in enumerate(items, 11):
        events = rows(
            c,
            "select * from review_event where project_id=%s and issue_id=%s and visibility='shared' order by event_version desc",
            p,
            i["id"],
        )

        def latest(action):
            return next((e for e in events if e["action"] == action), {})

        resp = latest("respond")
        resolution = latest("resolve")
        final = latest("mylar") or latest("verify")
        anchors = rows(
            c, "select * from anchor where project_id=%s and issue_id=%s", p, i["id"]
        )
        values = [
            f"{i['stage']} R{i['revision']}",
            str(i["number"]),
            i["reviewer"],
            i["functional_area"],
            "; ".join(a["label"] or "" for a in anchors if "§" in (a["label"] or "")),
            ", ".join(a["label"] or "" for a in anchors if not a["prior_id"]),
            ", ".join(a["label"] or "" for a in anchors if a["prior_id"]),
            i["body"],
            i["site"],
            i["responsible"],
            resp.get("action_code"),
            resp.get("note"),
            resp.get("changes", {}).get("responder")
            or (
                one(
                    c, "select display_name from app_user where id=%s", resp["actor_id"]
                )["display_name"]
                if resp
                else ""
            ),
            resolution.get("resolve_code"),
            resolution.get("changes", {}).get("meeting"),
            resolution.get("note"),
            "Y" if i["closure_basis"] == "verified" else "N",
            str(final["recorded_at"].date()) if final else "",
        ]
        values = [str(v or "") for v in values]
        for j, v in enumerate(values, 2):
            cell = ws.cell(r, j)
            cell.value = v
            cell.data_type = "s"
            if not template:
                cell.alignment = Alignment(wrap_text=True, vertical="top")
            elif not cell.has_style:
                cell._style = copy(ws.cell(11, j)._style)
        if not template:
            ws.row_dimensions[r].height = 55
        records.append((i, values))
    for column, codes in [("L", "A,C,D"), ("O", "A,D"), ("R", "Y,N")]:
        dv = DataValidation(type="list", formula1='"' + codes + '"', allow_blank=True)
        ws.add_data_validation(dv)
        dv.add(f"{column}11:{column}{max(11, 10 + len(items))}")
    buf = BytesIO()
    book.save(buf)
    buf.seek(0)
    content = buf.getvalue()
    b = batch(c, p, u, s, buf, "out")
    for i, v in records:
        c.execute(
            "insert into exchange_item values(%s,%s,%s,%s,%s,%s)",
            (p, b, str(i["number"]), i["id"], i["version"], Jsonb(v)),
        )
    audit(c, p, u, "export", batch=b, count=len(records))
    c.commit()
    return Response(
        content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f"attachment; filename=review-{b}.xlsx",
            "X-Batch": b,
        },
    )


def reconcile(c, p, u, s, buf, b, accepted, rid, revision):
    ws = safe_book(buf).active
    originals = {}
    if b:
        need(
            one(
                c,
                "select 1 from exchange_batch where project_id=%s and id=%s and direction='out' and submission_id=%s",
                p,
                b,
                s,
            )
        )
        originals = {
            x["external_no"]: x
            for x in rows(
                c,
                "select x.*,i.version,i.status from exchange_item x join issue i on i.id=x.issue_id and i.project_id=x.project_id where x.project_id=%s and batch_id=%s",
                p,
                b,
            )
        }
    data = []
    for row in ws.iter_rows(min_row=11, min_col=2, max_col=19):
        v = [str(cell.value) if cell.value is not None else "" for cell in row]
        if any("legend" in t.lower() for t in v[:2]):
            break
        if not any(v):
            continue
        need(
            all(cell.data_type != "f" for cell in row),
            "Formulas are not accepted in imported rows",
            422,
        )
        data.append(v)
    counts = Counter(v[1] for v in data)
    preview = []
    applied = []
    for v in data:
        key = v[1]
        old = originals.get(key)
        reason = ""
        if not key or counts[key] > 1:
            reason = "Duplicate or missing number"
        elif not b:
            if not v[7].strip():
                reason = "Missing comment"
        elif not old:
            reason = "Unknown number"
        elif v[:10] != old["row_snapshot"][:10] or v[13:] != old["row_snapshot"][13:]:
            reason = "Protected columns changed"
        elif old["version"] != old["issue_version"]:
            reason = "Stale issue"
        elif v[10:13] == old["row_snapshot"][10:13]:
            reason = "Unchanged"
        elif (
            old["status"] != "issued"
            or v[10] not in ["A", "C", "D"]
            or not all(x.strip() for x in v[11:13])
        ):
            reason = "Check response, name and status"
        preview.append(dict(key=key, reason=reason, comment=v[7], response=v[10:13]))
        if not reason and key in accepted:
            d = (
                dict(
                    action="respond",
                    issue_id=old["issue_id"],
                    version=old["version"],
                    note=v[11],
                    code=v[10],
                    responder=v[12],
                    revision=revision,
                )
                if b
                else dict(
                    action="historical",
                    submission_id=s,
                    body=v[7],
                    area=v[3],
                    note="Imported · " + key + " · " + " / ".join(v[:7]),
                )
            )
            result = issue(c, p, u, "pm", d, new())
            applied.append(str(result["issue_id"]))
    for k in originals.keys() - counts.keys():
        preview.append(dict(key=k, reason="Missing row"))
    if accepted:
        need(
            len(applied) == len(accepted),
            "Preview changed. Review conflicts again.",
            409,
        )
        buf.seek(0)
        bid = batch(c, p, u, s, buf, "in", b) if b else None
        audit(c, p, u, "import", batch=bid, issues=applied, request=str(rid))
    return {"rows": preview, "applied": applied}
