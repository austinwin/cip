from math import isfinite

from core import Jsonb, need, new, one, rows, serialize


def require_text(s):
    need(
        isinstance(s, str) and 0 < len(s.strip()) <= 10000,
        "Enter text (up to 10,000 characters)",
        422,
    )
    return s.strip()


def point(v, n=2):
    return (
        isinstance(v, list)
        and len(v) == n
        and all(type(k) in (int, float) and abs(k) < 1e12 and isfinite(k) for k in v)
    )


def location(c, p, u, i, a, purpose):
    f, page, s = a.get("file_id"), a.get("page_id"), a["submission_id"]
    kind = a.get("kind", "pdf")
    g = a["geometry"]
    need(one(c, "select 1 from submission where project_id=%s and id=%s", p, s))
    label = a.get("label", "")
    if kind == "pdf":
        row = one(
            c,
            """select pg.* from pdf_page pg join package_file pf using(project_id,file_id)
  join source_file sf on sf.project_id=pg.project_id and sf.id=pg.file_id
  where pg.project_id=%s and pg.id=%s and pg.file_id=%s and pf.submission_id=%s and sf.processing='ready'""",
            p,
            page,
            f,
            s,
        )
        need(row, "Page unavailable", 422)
        x, y, r, t = row["pdf_view"]
        if g.get("scope") == "sheet":
            # The complete CropBox identifies the page. It has no point marker.
            g = dict(
                scope="sheet",
                space="pdf-user",
                shape="box",
                points=[[x, y], [r, y], [r, t], [x, t]],
            )
            label = ""
        pts = g["points"]
        need(
            g.get("space") == "pdf-user"
            and g.get("rotation", 0) in [0, 90, 180, 270]
            and len(pts) == {"box": 4, "point": 1, "arrow": 2}.get(g.get("shape"))
            and all(point(v) and x <= v[0] <= r and y <= v[1] <= t for v in pts)
            and len({tuple(v) for v in pts}) == len(pts),
            "Invalid PDF geometry",
            422,
        )
        label = label or row["sheet_no"] or row["printed_label"]
    elif kind == "map":
        need(
            not f
            and not page
            and point(g["coordinates"])
            and abs(g["coordinates"][0]) <= 180
            and abs(g["coordinates"][1]) <= 90
            and g["type"] == "Point",
            "Invalid coordinates",
            422,
        )
    elif kind == "model":
        need(
            not page
            and one(
                c,
                "select 1 from package_file pf join source_file sf on sf.id=pf.file_id and sf.project_id=pf.project_id where pf.project_id=%s and pf.submission_id=%s and pf.file_id=%s and sf.kind='glb' and sf.processing='ready'",
                p,
                s,
                f,
            )
            and point(g["local"], 3)
            and point(g["camera"], 3)
            and point(g["target"], 3)
            and require_text(g["object"])
        )
    else:
        need(False)
    prior = a.get("prior_id")
    if prior:
        old = one(
            c,
            "select * from anchor where project_id=%s and issue_id=%s and id=%s",
            p,
            i,
            prior,
        )
        need(
            old
            and str(old["submission_id"]) != str(s)
            and one(
                c,
                "select 1 from submission n join submission o using(project_id) where n.project_id=%s and n.id=%s and o.id=%s and n.created_at>o.created_at",
                p,
                s,
                old["submission_id"],
            ),
            "Choose a newer submission",
            422,
        )
        purpose = "revision"
    aid = new()
    c.execute(
        """insert into anchor values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,default)""",
        (p, aid, i, s, f, page, kind, purpose, Jsonb(g), label, prior, u),
    )
    return aid


def issue(c, p, u, role, d, rid, number=None, *, source_row=None):
    action = d["action"]
    internal = role in ["pm", "reviewer"]
    pm = role == "pm"
    note = d.get("note", "").strip()
    evidence = None
    closure = None
    before = None
    changes = {"role": role}
    if action == "historical" and source_row:
        changes["source_row"] = source_row
    private = action in ["note", "draft", "edit"]
    if action in ["draft", "create", "historical"]:
        need(internal and (action != "historical" or pm))
        s = d["submission_id"]
        i = new()
        version = 1
        need(one(c, "select 1 from submission where project_id=%s and id=%s", p, s))
        number = (
            number
            or one(
                c,
                "select coalesce(max(number),0)+1 n from issue where project_id=%s",
                p,
            )["n"]
        )
        status = "issued" if action == "create" else "draft"
        need(
            status == "draft" or d.get("anchors") or note,
            "Add a location or explain project-wide scope",
            422,
        )
        if action == "create" and d.get("scope"):
            scope = d["scope"]
            need(scope in ("review", "sheet", "design"), "Invalid comment scope", 422)
            changes["scope"] = scope
            if scope == "sheet":
                need(
                    len(d["anchors"]) == 1
                    and d["anchors"][0]["submission_id"] == s
                    and d["anchors"][0]["geometry"].get("scope") == "sheet"
                    and d["anchors"][0].get("kind", "pdf") == "pdf",
                    "Select a page",
                    422,
                )
            else:
                need(not d.get("anchors"), "Unexpected comment location", 422)
            if scope == "design":
                drawing = one(
                    c,
                    "select id,title,version from design_sheet where project_id=%s and id=%s for share",
                    p,
                    d["design_id"],
                )
                need(
                    drawing and drawing["version"] == d["design_version"],
                    "The drawing changed. Reopen it before commenting.",
                    409,
                )
                changes["drawing"] = drawing
        assignee = d.get("assigned_to") or None
        if assignee:
            need(
                one(
                    c,
                    "select 1 from membership where project_id=%s and user_id=%s and active",
                    p,
                    assignee,
                )
            )
        c.execute(
            """insert into issue(project_id,id,number,origin_id,author_id,assigned_to,body,functional_area,status)
  values(%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
            (
                p,
                i,
                number,
                s,
                u,
                assignee,
                require_text(d["body"]),
                d.get("area"),
                status,
            ),
        )
        changes.update(body=d["body"], assigned_to=assignee)
    else:
        i = d["issue_id"]
        row = one(
            c, "select * from issue where project_id=%s and id=%s for update", p, i
        )
        need(
            row
            and (
                internal
                or (
                    role == "eor"
                    and row["assigned_to"] == u
                    and row["status"] != "draft"
                )
            )
        )
        before = status = row["status"]
        s = row["origin_id"]
        version = row["version"] + 1
        closure = row["closure_basis"]
        need(
            row["version"] == d["version"],
            "Another review was saved. Reload and review the latest activity before retrying.",
            409,
        )
        if action in [
            "reply",
            "note",
            "respond",
            "resolve",
            "verify",
            "reopen",
            "withdraw",
            "mylar",
        ]:
            require_text(note)
        if d.get("reply_to"):
            target = one(
                c,
                "select visibility from review_event where project_id=%s and issue_id=%s and id=%s",
                p,
                i,
                d["reply_to"],
            )
            need(
                action in ("reply", "note")
                and target
                and (
                    target["visibility"] == "shared"
                    or (internal and (private or status == "draft"))
                ),
                "This message cannot be quoted here",
            )
            changes["reply_to"] = d["reply_to"]
        if action == "respond":
            need(
                (role == "eor" or pm)
                and before == "issued"
                and d["code"] in ("A", "C", "D")
            )
            status = "verify" if d["code"] == "A" else "resolution"
            changes["intended_revision"] = require_text(d["revision"])
            if pm and d.get("responder"):
                changes["responder"] = d["responder"]
        elif action == "resolve":
            need(pm and before == "resolution" and d["code"] in ("A", "D"))
            from datetime import date

            changes["meeting"] = date.fromisoformat(d["date"]).isoformat()
            status = "verify" if d["code"] == "A" else "closed"
            if status == "closed":
                closure = "decision"
        elif action == "verify":
            need(pm and before == "verify")
            evidence = d["evidence_id"]
            a = one(
                c,
                "select * from anchor where project_id=%s and issue_id=%s and id=%s and purpose='revision'",
                p,
                i,
                evidence,
            )
            need(a, "Select a confirmed revised location", 422)
            s = a["submission_id"]
            pending = rows(
                c,
                """select id from anchor a where project_id=%s and issue_id=%s and prior_id is null and submission_id<>%s and not exists(select 1 from anchor b where b.project_id=a.project_id and b.prior_id=a.id and b.submission_id=%s)""",
                p,
                i,
                s,
                s,
            )
            if pending:
                changes.update(
                    exceptions=[str(x["id"]) for x in pending],
                    justification=require_text(d.get("exception")),
                )
            status = "closed"
            closure = "verified"
        elif action == "reopen":
            need(internal and before == "closed")
            status = "reopened"
            closure = None
        elif action == "withdraw":
            need(pm and before != "closed")
            status = "withdrawn"
        elif action == "mylar":
            need(pm and before == "closed")
        elif action == "issue":
            need(internal and before in ("draft", "reopened"))
            need(
                note
                or one(
                    c, "select 1 from anchor where project_id=%s and issue_id=%s", p, i
                ),
                "Scope or location required",
                422,
            )
            status = "issued"
        elif action == "edit":
            need(internal and before == "draft")
            changes.update(previous_body=row["body"], body=require_text(d["body"]))
            c.execute(
                "update issue set body=%s where project_id=%s and id=%s",
                (changes["body"], p, i),
            )
        elif action == "assign":
            need(
                internal
                and one(
                    c,
                    "select 1 from membership where project_id=%s and user_id=%s and active",
                    p,
                    d["assigned_to"],
                )
            )
            changes.update(
                previous_assignee=row["assigned_to"], assigned_to=d["assigned_to"]
            )
            c.execute(
                "update issue set assigned_to=%s where project_id=%s and id=%s",
                (d["assigned_to"], p, i),
            )
        elif action == "move":
            need(
                internal and before not in ("closed", "withdrawn"),
                "Only open review markers can be moved",
                403,
            )
            anchor = one(
                c,
                """select a.id, a.submission_id, a.geometry, pg.pdf_view from anchor a
                join pdf_page pg on pg.project_id=a.project_id and pg.id=a.page_id
                where a.project_id=%s and a.issue_id=%s and a.id=%s and a.kind='pdf'
                and not exists (select 1 from review_event e
                  where e.project_id=a.project_id and e.evidence_id=a.id)""",
                p,
                i,
                d["anchor_id"],
            )
            need(
                anchor and anchor["geometry"].get("scope") != "sheet",
                "Choose an editable marker on this issue",
                422,
            )
            position = d.get("position")
            need(point(position), "Invalid marker position", 422)
            original = anchor["geometry"]["points"]
            offset = [position[j] - original[0][j] for j in (0, 1)]
            x, y, r, t = anchor["pdf_view"]
            points = [[a + offset[0], b + offset[1]] for a, b in original]
            need(
                all(
                    x - 1e-6 <= a <= r + 1e-6 and y - 1e-6 <= b <= t + 1e-6
                    for a, b in points
                ),
                "Keep the marker inside the page",
                422,
            )
            changes.update(marker=str(anchor["id"]), points=points)
            s = anchor["submission_id"]
        elif action == "locate":
            need(internal and d.get("anchors"))
        elif action == "note":
            need(internal)
        else:
            need(action == "reply" and (internal or role == "eor"))
        c.execute(
            "update issue set status=%s,closure_basis=%s,version=%s where project_id=%s and id=%s",
            (status, closure, version, p, i),
        )
    if action in ["create", "draft", "locate"]:
        changes["added"] = [
            location(
                c,
                p,
                u,
                i,
                a,
                "origin" if j == 0 and action != "locate" else "reference",
            )
            for j, a in enumerate(d.get("anchors", []))
        ]
    changes.update(previous=before, status=status, closure=closure)
    c.execute(
        """insert into review_event values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,default,%s)""",
        (
            p,
            new(),
            i,
            s,
            u,
            version,
            action,
            note,
            "internal" if private or status == "draft" else "shared",
            d.get("code") if action == "respond" else None,
            d.get("code") if action == "resolve" else None,
            evidence,
            Jsonb(changes, dumps=serialize),
            rid,
        ),
    )
    return {"issue_id": i, "version": version}
