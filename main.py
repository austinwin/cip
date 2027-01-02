import re
from typing import Annotated
from uuid import UUID

import psycopg
from fastapi import Form, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles

import admin
import attachments
import design
import markup
import portfolio
from auth import C, User, app, issuer
from core import (
    Jsonb,
    audit,
    dev,
    need,
    new,
    one,
    ph,
    read,
    rows,
    serialize,
    upload,
)
from fixtures import synthetic
from issues import issue, require_text
from maps import layers

app.include_router(admin.router)


def invalid(request, exc):
    return JSONResponse(
        {"detail": "Invalid data or duplicate entry. Check your selection."}, 422
    )


for ex in (ValueError, KeyError, TypeError, psycopg.IntegrityError, psycopg.DataError):
    app.add_exception_handler(ex, invalid)


@app.get("/health")
def health(c=C):
    return one(c, "select true as ok")


def role_for(c, p, u):
    m = one(
        c,
        "select role from membership where project_id=%s and user_id=%s and active",
        p,
        u,
    )
    need(m)
    return m["role"]


def file_access(c, p, f, u):
    role = role_for(c, p, u)
    if role == "eor":
        need(
            one(
                c,
                "select 1 from released where project_id=%s and user_id=%s and file_id=%s",
                p,
                u,
                f,
            )
        )
    file = one(
        c,
        "select * from source_file where project_id=%s and id=%s and processing='ready' and kind in ('pdf','glb')",
        p,
        f,
    )
    need(file)
    return file


@app.get("/api/portfolio")
def projects(c=C, user=User):
    return portfolio.directory(c, user["id"])


@app.get("/api/p/{p}/markup/{s}/{f}")
def annotations(p: UUID, s: UUID, f: UUID, c=C, user=User):
    need(role_for(c, p, user["id"]) != "eor")
    return markup.list_marks(c, p, s, f)


@app.get("/api/me")
def me(c=C, user=User):
    return {
        **user,
        "projects": rows(
            c,
            "select id,title,role from project join membership on id=project_id where active and user_id=%s order by title",
            user["id"],
        ),
    }


@app.get("/api/p/{p}/activity")
def activity(p: UUID, c=C, user=User):
    role = role_for(c, p, user["id"])
    return one(
        c,
        """select count(*) as threads,coalesce(sum(version),0) as changes
       from issue where project_id=%s and (not %s or (assigned_to=%s and status<>'draft'))""",
        p,
        role == "eor",
        user["id"],
    ) | {
        "role": role,
        "markups": 0
        if role == "eor"
        else one(
            c,
            "select coalesce(sum(version),0) as revision from pdf_markup where project_id=%s",
            p,
        )["revision"],
    }


@app.get("/api/p/{p}")
def workspace(p: UUID, c=C, user=User):
    u = user["id"]
    role = role_for(c, p, u)
    eor = role == "eor"
    files = rows(
        c,
        """select sf.id,file_name,bytes,kind,processing,pages,error,pf.slot,pf.submission_id,
 array(select user_id from released r where r.project_id=sf.project_id and r.file_id=sf.id) as releases
 from source_file sf join package_file pf on pf.project_id=sf.project_id and pf.file_id=sf.id
 where sf.project_id=%s order by sf.uploaded_at""",
        p,
    )
    if eor:
        files = [f for f in files if u in f["releases"]]
    for f in files:
        if role != "pm":
            del f["releases"]
    ids = [f["id"] for f in files]
    pages = rows(
        c,
        """select id,file_id,page_no,sheet_no,printed_label,rotation,ocr from pdf_page
 where project_id=%s and file_id=any(%s::uuid[]) order by page_no""",
        p,
        ids,
    )
    issues = rows(
        c,
        """select * from issue where project_id=%s and (not %s or (assigned_to=%s and status<>'draft')) order by number""",
        p,
        eor,
        u,
    )
    ii = [i["id"] for i in issues]
    anchors = rows(
        c,
        "select * from anchor where project_id=%s and issue_id=any(%s::uuid[]) and (file_id is null or file_id=any(%s::uuid[])) order by created_at,id",
        p,
        ii,
        ids,
    )
    # Anchors are immutable. Project the latest authorized location onto each
    # visible marker, including moves made before an issue was published.
    moved = {
        m["marker"]: m["points"]
        for m in rows(
            c,
            """select distinct on (changes->>'marker') changes->>'marker' marker,
                   changes->'points' points from review_event
               where project_id=%s and issue_id=any(%s::uuid[]) and action='move'
               order by changes->>'marker',event_version desc""",
            p,
            ii,
        )
    }
    for anchor in anchors:
        if str(anchor["id"]) in moved:
            anchor["geometry"]["points"] = moved[str(anchor["id"])]
    events = rows(
        c,
        """select e.*,a.display_name,
            (select json_agg(json_build_object('id',f.id,'name',f.filename,'type',f.media_type,'bytes',octet_length(f.content)) order by f.position)
             from review_attachment f where f.project_id=e.project_id and f.event_id=e.id) attachments
             from review_event e join app_user a on a.id=actor_id where project_id=%s and issue_id=any(%s::uuid[]) and (not %s or visibility='shared') order by recorded_at,event_version""",
        p,
        ii,
        eor,
    )
    for e in events:
        if eor:
            e["changes"] = {
                k: v
                for k, v in e["changes"].items()
                if k
                in [
                    "status",
                    "previous",
                    "role",
                    "intended_revision",
                    "reply_to",
                    "scope",
                    "meeting",
                    "closure",
                ]
            }
    members = rows(
        c,
        "select id,display_name,role from membership join app_user on id=user_id where project_id=%s and active and not disabled and (not %s or user_id=%s) order by display_name",
        p,
        eor,
        u,
    )
    submissions = rows(
        c, "select * from submission where project_id=%s order by created_at", p
    )
    if eor:
        submissions = [
            s
            for s in submissions
            if s["id"] in [f["submission_id"] for f in files]
            or any(i["origin_id"] == s["id"] for i in issues)
        ]
    return dict(
        role=role,
        files=files,
        pages=pages,
        issues=issues,
        events=events,
        anchors=anchors,
        members=members,
        submissions=submissions,
        completed=rows(
            c,
            "select page_id,submission_id from completed where project_id=%s and user_id=%s",
            p,
            u,
        ),
        layers={k: v.get("attribution", k) for k, v in layers.items()},
        overlays=rows(
            c,
            "select distinct on (changes->>'page_id',changes->>'submission_id') changes from project_event where project_id=%s and action='calibrate' order by changes->>'page_id',changes->>'submission_id',recorded_at desc",
            p,
        )
        if not eor
        else [],
        history=rows(
            c,
            "select action,changes,recorded_at,display_name from project_event join app_user on actor_id=app_user.id where project_id=%s order by recorded_at desc",
            p,
        )
        if role == "pm"
        else [],
        corrections=rows(
            c,
            "select changes from project_event where project_id=%s and action='correction' and (actor_id=%s or %s)",
            p,
            u,
            role == "pm",
        ),
        sessions=rows(
            c,
            "select * from review_session where project_id=%s and (user_id=%s or %s)",
            p,
            u,
            role == "pm",
        ),
    )


@app.get("/api/p/{p}/search")
def search(p: UUID, q: str, c=C, user=User):
    u = user["id"]
    role = role_for(c, p, u)
    return rows(
        c,
        """select pg.id,substring(plain_text from greatest(1,strpos(lower(plain_text),lower(%s))-32) for 125) excerpt
 from pdf_page pg join source_file sf on pg.file_id=sf.id and pg.project_id=sf.project_id
 where pg.project_id=%s and processing='ready' and (not %s or exists(select 1 from released r where r.project_id=pg.project_id and r.file_id=pg.file_id and r.user_id=%s))
 and (strpos(lower(concat_ws(' ',sheet_no,printed_label,plain_text)),lower(%s))>0 or to_tsvector('simple',plain_text) @@ plainto_tsquery('simple',%s)) order by page_no""",
        q,
        p,
        role == "eor",
        u,
        q,
        q,
    )


@app.get("/api/p/{p}/thumb/{page}")
def thumb(p: UUID, page: UUID, c=C, user=User):
    pg = one(
        c,
        "select file_id,thumbnail from pdf_page where project_id=%s and id=%s",
        p,
        page,
    )
    need(pg)
    file_access(c, p, pg["file_id"], user["id"])
    return Response(bytes(pg["thumbnail"]), media_type="image/jpeg")


@app.get("/api/p/{p}/file/{f}")
def content(p: UUID, f: UUID, request: Request, c=C, user=User):
    file = file_access(c, p, f, user["id"])
    size = file["bytes"]
    start, end = 0, size - 1
    headers = {"Accept-Ranges": "bytes"}
    r = request.headers.get("range")
    if r:
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", r)
        if not m or not any(m.groups()):
            return Response(
                status_code=416, headers={"Content-Range": f"bytes */{size}"}
            )
        if m[1]:
            start = int(m[1])
            end = min(end, int(m[2] or end))
        else:
            start = max(0, size - int(m[2]))
        if start > end:
            return Response(
                status_code=416, headers={"Content-Range": f"bytes */{size}"}
            )
        headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    headers["Content-Length"] = str(end - start + 1)
    return StreamingResponse(
        read(c, file["object_key"], start, end),
        status_code=206 if r else 200,
        headers=headers,
        media_type="application/pdf" if file["kind"] == "pdf" else "model/gltf-binary",
    )


def lock(c, u, rid, payload):
    import hmac

    key = one(c, "select value from settings where name='session'")["value"].encode()
    fp = hmac.digest(key, serialize(payload).encode(), "sha256").hex()
    c.execute("select pg_advisory_xact_lock(hashtext(%s))", (str(rid),))
    prior = one(c, "select * from receipt where actor=%s and id=%s", u, rid)
    if prior:
        need(prior["fingerprint"] == fp, "Request key already used", 409)
    else:
        c.execute("insert into receipt values(%s,%s,%s,null)", (u, rid, fp))
    return prior


def done(c, u, rid, result):
    c.execute(
        "update receipt set result=%s where actor=%s and id=%s",
        (Jsonb(result, dumps=serialize), u, rid),
    )
    c.commit()
    return result


def package(c, p, s, open_only=False):
    sub = one(
        c, "select * from submission where project_id=%s and id=%s for update", p, s
    )
    need(
        sub and (not open_only or not sub["sealed_at"]),
        "Invalid or sealed submission",
        409,
    )
    return sub


@app.post("/api/p/{p}/upload")
def receive(
    p: UUID,
    file: UploadFile,
    submission_id: UUID = Form(),
    slot: str = Form(),
    request_id: UUID = Form(),
    c=C,
    user=User,
):
    u = user["id"]
    need(role_for(c, p, u) == "pm")
    kind = file.filename.lower().split(".")[-1]
    need(kind in ["pdf", "glb"], "Upload PDF or GLB", 422)
    if prior := lock(
        c,
        u,
        request_id,
        [p, submission_id, slot, file.filename, file.size, digest_stream(file.file)],
    ):
        return prior["result"]
    package(c, p, submission_id, True)
    f = upload(
        c, p, u, submission_id, require_text(slot), file.filename, file.file, kind
    )
    return done(c, u, request_id, {"file": f})


def digest_stream(stream):
    import hashlib

    stream.seek(0)
    h = hashlib.file_digest(stream, "sha256")
    stream.seek(0)
    return h.hexdigest()


@app.post("/api/command/files")
def with_attachments(
    files: list[UploadFile], payload: Annotated[str, Form()], c=C, user=User
):
    import json

    d = json.loads(payload)
    need(
        isinstance(d, dict)
        and d.get("project_id")
        and d.get("action")
        in (
            "create",
            "draft",
            "reply",
            "note",
            "respond",
            "resolve",
            "verify",
            "issue",
            "edit",
            "reopen",
            "withdraw",
            "mylar",
        ),
        "Choose a comment or review action",
        422,
    )
    need(role_for(c, d["project_id"], user["id"]) in ("pm", "reviewer", "eor"))
    return apply_command(d, c, user, attachments.validate(files))


@app.get("/api/p/{p}/attachments/{file_id}")
def attachment(p: UUID, file_id: UUID, preview: bool = False, c=C, user=User):
    u = user["id"]
    return attachments.download(c, p, u, role_for(c, p, u), file_id, preview)


@app.post("/api/command")
def command(d: dict, c=C, user=User):
    return apply_command(d, c, user)


def apply_command(d, c, user, parts=None):
    u = user["id"]
    a = d["action"]
    rid = UUID(d["request_id"])
    p = d.get("project_id")
    if p:
        one(c, "select 1 from project where id=%s for update", p)
        role = role_for(c, p, u)
    else:
        need(a in ["project", "demo"] and user["manager"])
        role = "pm"
    if prior := lock(c, u, rid, [d, attachments.fingerprint(parts)] if parts else d):
        return prior["result"]
    result = execute(c, p, u, role, a, d, rid, user)
    if parts:
        attachments.store(c, p, rid, result, parts)
    return done(c, u, rid, result or {})


def execute(c, p, u, role, a, d, rid, user):
    pm = role == "pm"
    internal = role in ("pm", "reviewer")
    s = d.get("submission_id")
    if a in ("project", "demo"):
        need(user["manager"])
        p = new()
        s = new()
        c.execute(
            "insert into project(id,title) values(%s,%s)",
            (p, "North Basin Station" if a == "demo" else require_text(d["title"])),
        )
        c.execute("insert into membership values(%s,%s,'pm',true)", (p, u))
        c.execute(
            "insert into submission(project_id,id,stage,revision,created_by) values(%s,%s,%s,0,%s)",
            (p, s, require_text(d.get("stage", "90%")), u),
        )
        if a == "project":
            portfolio.save(c, p, u, {**d, "lead_id": str(u)}, True)
        if a == "demo":
            if dev:
                c.execute(
                    "insert into membership select %s,id,subject_id,true from app_user where issuer='local' and subject_id in ('reviewer','viewer','eor')",
                    (p,),
                )
            for slot in ("Drawings", "Manual", "Report"):
                upload(c, p, u, s, slot, slot + ".pdf", synthetic(slot))
            audit(c, p, u, "demo", submission=s)
        return {"project_id": p}
    if a in ("markup", "markup_visibility", "markup_edit"):
        return markup.update(c, p, u, role, d)
    if a in ("profile", "milestone"):
        need(pm)
        if a == "profile":
            portfolio.save(c, p, u, d)
        else:
            portfolio.milestone(c, p, u, d)
        return
    if a == "sampleIssues":
        need(
            pm
            and one(
                c,
                "select 1 from project_event where project_id=%s and action='demo' and changes->>'submission'=%s",
                p,
                s,
            )
            and not one(c, "select 1 from issue where project_id=%s", p)
        )
        eor = one(
            c,
            "select user_id from membership where project_id=%s and role='eor' and active",
            p,
        )
        if eor:
            c.execute(
                "insert into released select project_id,file_id,%s from package_file where project_id=%s and submission_id=%s on conflict do nothing",
                (eor["user_id"], p, s),
            )
        for num, x, device in [(18, 467, "PLC"), (19, 707, "radio")]:
            anchors = []
            for slot, n in [
                ("Drawings", 23),
                ("Drawings", 24),
                ("Drawings", 25),
                ("Manual", 363),
            ]:
                pg = one(
                    c,
                    "select pg.* from package_file pf join pdf_page pg using(project_id,file_id) where pf.project_id=%s and pf.submission_id=%s and pf.slot=%s and pg.page_no=%s",
                    p,
                    s,
                    slot,
                    n,
                )
                need(pg, "Indexing is still in progress", 409)
                anchors.append(
                    dict(
                        file_id=pg["file_id"],
                        page_id=pg["id"],
                        submission_id=s,
                        label=pg["printed_label"] if n < 30 else "13311-14 §3.02.F",
                        geometry={
                            "space": "pdf-user",
                            "rotation": 0,
                            "shape": "point" if n < 30 else "box",
                            "points": [[x, 335]]
                            if n < 30
                            else [[49, 602], [465, 602], [465, 576], [49, 576]],
                        },
                    )
                )
            issue(
                c,
                p,
                u,
                role,
                dict(
                    action="create",
                    submission_id=s,
                    assigned_to=eor and eor["user_id"],
                    body=f"Provide a dedicated UPS for the {device} panel. Confirm the backup supply meets section 13311, paragraph 3.02.F.",
                    area="Electrical",
                    anchors=anchors,
                ),
                new(),
                num,
            )
        return {}
    if a == "member":
        need(pm and d["role"] in ["reviewer", "viewer", "pm", "eor"])
        name = require_text(d["name"])
        provider = issuer if d.get("oidc") else "local"
        need(provider)
        if provider == "local":
            name = name.lower()
        who = one(
            c,
            "select id from app_user where issuer=%s and subject_id=%s",
            provider,
            name,
        )
        if not who:
            need(
                user["manager"]
                and (provider != "local" or len(d.get("password", "")) >= 14),
                "New accounts need a manager and a password of 14+ characters",
                422,
            )
            who = one(
                c,
                "insert into app_user values(%s,%s,%s,%s,%s,false) returning id",
                new(),
                provider,
                name,
                require_text(d["display_name"]),
                ph.hash(d["password"]) if provider == "local" else None,
            )
        admin.membership(c, p, u, who["id"], d["role"])
        return
    if a == "remove":
        need(pm)
        admin.membership(c, p, u, UUID(d["member"]), None)
        return
    elif a == "release":
        need(
            pm
            and one(
                c,
                "select 1 from membership where project_id=%s and user_id=%s and role='eor' and active",
                p,
                d["member"],
            )
        )
        c.execute(
            "insert into released values(%s,%s,%s) on conflict do nothing"
            if d["enabled"]
            else "delete from released where project_id=%s and file_id=%s and user_id=%s",
            (p, d["file_id"], d["member"]),
        )
    elif a == "submission":
        need(pm)
        prev = package(c, p, s)
        sid = new()
        c.execute(
            "insert into submission(project_id,id,stage,revision,previous_id,created_by) values(%s,%s,%s,%s,%s,%s)",
            (p, sid, require_text(d["stage"]), d["revision"], s, u),
        )
        c.execute(
            "insert into package_file select project_id,%s,file_id,slot from package_file where project_id=%s and submission_id=%s and slot=any(%s::text[])",
            (sid, p, s, d.get("carry", [])),
        )
        if d.get("sample") and one(
            c, "select 1 from project_event where project_id=%s and action='demo'", p
        ):
            upload(
                c, p, u, sid, "Drawings", "Drawings R1.pdf", synthetic("Drawings", 1)
            )
        audit(c, p, u, a, previous=prev["id"], submission=sid)
        return {"submission_id": sid}
    elif a in ["seal", "approve"]:
        need(pm)
        sub = package(c, p, s)
        manifest = rows(
            c,
            "select file_id,slot,processing from package_file pf join source_file sf on pf.project_id=sf.project_id and pf.file_id=sf.id where pf.project_id=%s and pf.submission_id=%s",
            p,
            s,
        )
        need(
            manifest and all(x["processing"] == "ready" for x in manifest),
            "Finish indexing first",
            409,
        )
        if a == "seal":
            need(not sub["sealed_at"])
            c.execute(
                "update submission set sealed_at=now() where project_id=%s and id=%s",
                (p, s),
            )
        else:
            need(sub["sealed_at"])
            require_text(d["note"])
            d["outstanding"] = rows(
                c,
                "select id,version from issue where project_id=%s and status not in ('closed','withdrawn')",
                p,
            )
        d["manifest"] = manifest
    elif a == "calibrate":
        from maps import approve

        need(pm)
        d["fit"] = approve(c, p, d)
    elif a == "index":
        need(internal)
        pg = one(
            c,
            "select sheet_no,printed_label from pdf_page where project_id=%s and id=%s for update",
            p,
            d["page_id"],
        )
        need(pg and pg == d["previous"], "Page index changed. Reload to compare.", 409)
        c.execute(
            "update pdf_page set sheet_no=%s,printed_label=%s where project_id=%s and id=%s",
            (d.get("sheet_no"), require_text(d["printed_label"]), p, d["page_id"]),
        )
    elif a == "retry":
        need(pm)
        c.execute(
            "update source_file set attempts=0,lease=null,processing='quarantine' where project_id=%s and id=%s and processing='failed'",
            (p, d["file_id"]),
        )
    elif a == "complete":
        need(internal)
        c.execute(
            "insert into completed values(%s,%s,%s,%s,%s) on conflict do nothing"
            if d["enabled"]
            else "delete from completed where project_id=%s and user_id=%s and submission_id=%s and page_id=%s and file_id=%s",
            (p, u, s, d["page_id"], d["file_id"]),
        )
    elif a in ("start", "pause", "beat", "correction"):
        need(internal)
        package(c, p, s)
        if a == "correction":
            require_text(d["note"])
            need(type(d["seconds"]) == int and abs(d["seconds"]) <= 86400)
        elif a == "start":
            c.execute(
                "update review_session set ended_at=last_active_at where user_id=%s and ended_at is null",
                (u,),
            )
            c.execute(
                "insert into review_session values(%s,%s,%s,%s,now(),now(),null,0)",
                (p, new(), u, s),
            )
        else:
            c.execute(
                """update review_session set active_seconds=active_seconds+least(45,floor(extract(epoch from now()-last_active_at))::int),last_active_at=now(),ended_at=case when %s then now() end where user_id=%s and project_id=%s and submission_id=%s and ended_at is null""",
                (a == "pause", u, p, s),
            )
            return
    else:
        return issue(c, p, u, role, d, rid)
    audit(
        c,
        p,
        u,
        a,
        **{k: v for k, v in d.items() if k not in ("action", "password")},
        actor=str(u),
    )


@app.get("/")
@app.get("/projects")
@app.get("/projects/{p}")
@app.get("/projects/{p}/design")
@app.get("/projects/{p}/comments")
@app.get("/projects/{p}/issues/{i}")
def home(p: str = "", i: str = ""):
    return FileResponse("dist/index.html")


app.mount("/assets", StaticFiles(directory="dist/assets", check_dir=False))


@app.post("/api/p/{p}/export")
def workbook(
    p: UUID,
    submission_id: UUID = Form(),
    template: UploadFile | None = None,
    c=C,
    user=User,
):
    from exchange import export

    need(role_for(c, p, user["id"]) == "pm")
    return export(c, p, user["id"], submission_id, template.file if template else None)


@app.post("/api/p/{p}/exchange")
def exchange(
    p: UUID,
    file: UploadFile,
    submission_id: UUID = Form(),
    request_id: UUID = Form(),
    batch: str = Form(""),
    accepted: str = Form("[]"),
    revision: str = Form(""),
    c=C,
    user=User,
):
    import json

    from exchange import reconcile

    u = user["id"]
    need(role_for(c, p, u) == "pm")
    one(c, "select id from project where id=%s for update", p)
    package(c, p, submission_id)
    keys = json.loads(accepted)
    if keys and (
        prior := lock(
            c,
            u,
            request_id,
            [p, submission_id, batch, keys, digest_stream(file.file), revision],
        )
    ):
        return prior["result"]
    result = reconcile(
        c, p, u, submission_id, file.file, batch or None, keys, request_id, revision
    )
    return done(c, u, request_id, result) if keys else result


@app.post("/api/p/{p}/calibration")
def preview_calibration(p: UUID, d: dict, c=C, user=User):
    from maps import calibrate

    need(role_for(c, p, user["id"]) == "pm")
    return calibrate(c, p, d)


@app.get("/api/p/{p}/tiles/{name}/{z}/{x}/{y}")
def map_tile(p: UUID, name: str, z: int, x: int, y: int, c=C, user=User):
    import httpx

    role_for(c, p, user["id"])
    need(name in layers and 0 <= z <= 21 and 0 <= x < 2**z and 0 <= y < 2**z)
    url = (
        layers[name]["url"]
        .replace("{z}", str(z))
        .replace("{x}", str(x))
        .replace("{y}", str(y))
    )
    need(url.startswith("https://"))
    try:
        with httpx.stream("GET", url, timeout=6, follow_redirects=False) as response:
            mime = response.headers.get("content-type", "").split(";")[0]
            need(
                response.status_code == 200
                and mime in ("image/jpeg", "image/png", "image/webp"),
                "Unavailable tile",
                502,
            )
            buf = bytearray()
            for chunk in response.iter_bytes():
                buf.extend(chunk)
                need(len(buf) <= 4 * 1024 * 1024, "Tile too large", 502)
            return Response(bytes(buf), media_type=mime)
    except httpx.HTTPError:
        need(False, "Unavailable tile", 502)


@app.get("/api/p/{p}/designs")
def designs(p: UUID, c=C, user=User):
    return design.index(c, p, role_for(c, p, user["id"]))


@app.get("/api/p/{p}/designs/{sheet}")
def get_design(p: UUID, sheet: UUID, c=C, user=User):
    return design.get(c, p, role_for(c, p, user["id"]), sheet)


@app.post("/api/p/{p}/designs")
def save_design(p: UUID, d: design.Sheet, c=C, user=User):
    return design.save(c, p, user["id"], role_for(c, p, user["id"]), d)


@app.post("/api/p/{p}/history")
def import_history(
    p: UUID,
    files: list[UploadFile],
    submission_id: Annotated[UUID, Form()],
    request_id: Annotated[UUID, Form()],
    accepted: str = Form("[]"),
    mapping: str = Form("{}"),
    c=C,
    user=User,
):
    import json

    from history import history

    u = user["id"]
    need(role_for(c, p, u) == "pm")
    need(
        1 <= len(files) <= 10 and sum(f.size or 0 for f in files) <= 30 << 20,
        "Choose up to 10 workbooks, 30 MB total",
        413,
    )
    keys = json.loads(accepted)
    overrides = json.loads(mapping)
    digests = [digest_stream(f.file) for f in files]
    need(len(set(digests)) == len(files), "The same workbook was selected twice", 422)
    if keys:
        one(c, "select 1 from project where id=%s for update", p)
        need(role_for(c, p, u) == "pm")
        if prior := lock(
            c,
            u,
            request_id,
            [
                "history",
                p,
                submission_id,
                digests,
                [f.filename for f in files],
                overrides,
                keys,
            ],
        ):
            return prior["result"]
    package(c, p, submission_id)
    result = history(
        c, p, u, submission_id, files, digests, overrides, keys, request_id
    )
    return done(c, u, request_id, result) if keys else result
