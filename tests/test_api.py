"""Requires a disposable empty database. Never set TEST_DATABASE_URL to a shared DB."""

import os
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from uuid import uuid4

import openpyxl
import psycopg
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas


@pytest.fixture(scope="module")
def service():
    url = os.environ["TEST_DATABASE_URL"]
    with psycopg.connect(url) as c:
        assert not c.execute("select to_regclass('app_user')").fetchone()[0], (
            "Use an empty test database"
        )
    os.environ.update(REVIEW_DEV="1", DATABASE_URL=url)
    from fixtures import synthetic
    from main import app
    from worker import run

    return app, run, synthetic


def test_full_review(service):
    app, run, synthetic = service

    def login(name):
        c = TestClient(app, headers={"X-Review": "1"})
        assert (
            c.post(
                "/api/login", json={"name": name, "password": "local-review"}
            ).status_code
            == 200
        )
        return c

    pm, reviewer, eor, viewer = map(login, ["pm", "reviewer", "eor", "viewer"])

    def key():
        return str(uuid4())

    def cmd(client, a, status=200, **kwargs):
        response = client.post(
            "/api/command",
            json={"project_id": p, "action": a, "request_id": key(), **kwargs},
        )
        assert response.status_code == status, response.text[:500]
        return response.json()

    p = None
    p = cmd(pm, "project", title="Synthetic integration")["project_id"]
    root = "/api/p/" + p

    def state(c=pm):
        r = c.get(root)
        assert r.status_code == 200
        return r.json()

    assert (
        reviewer.get(root).status_code == 403
        and TestClient(app).get(root).status_code == 401
    )
    s = state()["submissions"][0]["id"]

    def upload(slot, stream, sub=s, code=200, client=pm):
        r = client.post(
            root + "/upload",
            data={"submission_id": sub, "slot": slot, "request_id": key()},
            files={"file": ("test.pdf", stream)},
        )
        assert r.status_code == code, r.text
        return r.json().get("file")

    upload("Bad", b"plain text", code=422)
    for name in ["reviewer", "viewer", "eor"]:
        cmd(pm, "member", role=name, name=name)
    upload("Unauthorized", synthetic("Drawings"), client=reviewer, code=403)
    f = upload("Drawings", synthetic("Drawings"))
    m = upload("Manual", synthetic("Manual"))
    upload("Report", synthetic("Report"))
    assert pm.get(root + "/file/" + f).status_code == 403
    for _ in range(3):
        assert run()
    w = state()
    assert len(w["pages"]) == 712 and all(
        x["processing"] == "ready" for x in w["files"]
    )
    assert len(pm.get(root + "/search?q=3.02.F").json()) == 1
    assert not state(eor)["files"] and not eor.get(root + "/search?q=UPS").json()

    def pg(fid, n):
        return next(
            x for x in state()["pages"] if x["page_no"] == n and x["file_id"] == fid
        )

    def point(file, n, sub=s, x=465):
        return dict(
            submission_id=sub,
            file_id=file,
            page_id=pg(file, n)["id"],
            geometry={"space": "pdf-user", "shape": "point", "points": [[x, 335]]},
        )

    anchors = [point(f, n) for n in [23, 24, 25]] + [point(m, 363)]
    assert [pg(f, n)["sheet_no"] for n in [23, 24, 25]] == ["E-4", "E-5", "E-6"]
    assert pg(m, 363)["printed_label"] == "13311-14"
    uid = next(x["id"] for x in w["members"] if x["role"] == "eor")
    for path in ["/thumb/" + anchors[0]["page_id"], "/file/" + f]:
        assert eor.get(root + path, headers={"Range": "bytes=0-5"}).status_code == 403
        assert pm.get(root + path).status_code == 200
    cmd(pm, "release", file_id=f, member=uid, enabled=True)
    assert (
        eor.get(root + "/file/" + f, headers={"Range": "bytes=0-4"}).content == b"%PDF-"
    )
    assert (
        pm.get(root + "/file/" + f, headers={"Range": "bytes=99999999-"}).status_code
        == 416
    )
    plan = dict(
        submission_id=s,
        page_id=pg(f, 1)["id"],
        file_id=f,
        region=[0, 0, 500, 400],
        controls=[
            [0, 0, 0, 0],
            [100, 0, 0.001, 0],
            [0, 100, 0, 0.001],
            [100, 100, 0.001, 0.001],
        ],
        is_site_plan=True,
        note="Synthetic calibration only",
        tolerance=1,
    )
    assert pm.post(root + "/calibration", json=plan).json()["accepted"]
    cmd(reviewer, "calibrate", 403, **plan)
    cmd(pm, "calibrate", **plan)
    assert state(reviewer)["overlays"] and not state(eor)["overlays"]
    plan["controls"][3][3] = 0.5
    cmd(pm, "calibrate", 422, **plan)
    assert pm.get(root + "/tiles/unapproved/1/0/0").status_code == 403
    cmd(pm, "seal", submission_id=s)
    cmd(pm, "approve", submission_id=s, note="Synthetic acceptance")
    cmd(reviewer, "start", submission_id=s)
    cmd(reviewer, "beat", submission_id=s)
    cmd(reviewer, "pause", submission_id=s)
    cmd(reviewer, "correction", submission_id=s, note="Review adjustment", seconds=90)
    assert (
        state(reviewer)["sessions"][0]["ended_at"]
        and state(reviewer)["corrections"][0]["changes"]["seconds"] == 90
    )
    cmd(
        reviewer,
        "complete",
        submission_id=s,
        file_id=f,
        page_id=pg(f, 1)["id"],
        enabled=True,
    )
    assert state(reviewer)["completed"] and not state()["completed"]
    upload("Closed", synthetic("Report"), code=409)
    create = dict(body="Check UPS", submission_id=s, anchors=anchors, assigned_to=uid)
    cmd(viewer, "create", 403, **create)
    cmd(pm, "create", 422, **{**create, "anchors": [point(f, 23, x=5000)]})
    req = key()
    i = cmd(reviewer, "create", request_id=req, **create)["issue_id"]
    assert cmd(reviewer, "create", request_id=req, **create)["issue_id"] == i
    j = cmd(pm, "create", **{**create, "assigned_to": None})["issue_id"]
    assert i != j and len(state()["anchors"]) == 8 and len(state(eor)["anchors"]) == 3
    cmd(eor, "reply", 403, issue_id=j, version=1, note="not assigned")
    cmd(pm, "note", issue_id=i, version=1, note="confidential")
    assert "confidential" not in eor.get(root).text

    def race(n):
        return pm.post(
            "/api/command",
            json=dict(
                project_id=p,
                action="reply",
                issue_id=i,
                version=2,
                note=str(n),
                request_id=key(),
            ),
        ).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(race, [1, 2])) == [200, 409]
    cmd(
        eor,
        "respond",
        issue_id=i,
        version=3,
        code="D",
        note="Review sizing",
        revision="R1",
    )
    cmd(
        reviewer,
        "resolve",
        403,
        issue_id=i,
        version=4,
        note="Not PM",
        code="A",
        date="2026-12-01",
    )
    cmd(
        pm, "resolve", issue_id=i, version=4, note="Agreed", code="A", date="2026-12-01"
    )
    old = next(
        a for a in state()["anchors"] if a["issue_id"] == i and a["purpose"] == "origin"
    )
    cmd(
        pm,
        "verify",
        422,
        issue_id=i,
        version=5,
        note="Old evidence",
        evidence_id=old["id"],
    )
    s2 = cmd(
        pm, "submission", submission_id=s, stage="90%", revision=1, carry=["Manual"]
    )["submission_id"]
    f2 = upload("Drawings", synthetic("Drawings", 1), s2)
    assert run()
    assert pg(f2, 24)["sheet_no"] == "E-4"
    cmd(
        reviewer,
        "locate",
        issue_id=i,
        version=5,
        anchors=[dict(**point(f2, 24, s2, x=503), prior_id=old["id"])],
    )
    evidence = next(a for a in state()["anchors"] if a["prior_id"] == old["id"])
    cmd(
        pm,
        "verify",
        issue_id=i,
        version=6,
        note="Confirmed on E-4",
        exception="Other anchors for context only",
        evidence_id=evidence["id"],
    )
    assert (
        old in state()["anchors"]
        and state()["issues"][0]["closure_basis"] == "verified"
    )
    assert eor.post(root + "/export", data={"submission_id": s}).status_code == 403
    export = pm.post(root + "/export", data={"submission_id": s})
    assert export.status_code == 200, export.text[:150]
    book = openpyxl.load_workbook(BytesIO(export.content))
    sheet = book.active
    assert (
        sheet["C11"].value == "1"
        and sheet["C12"].value == "2"
        and "confidential" not in str(list(sheet.values))
    )
    sheet["L12"] = "A"
    sheet["M12"] = "Agreed"
    sheet["N12"] = "Synthetic"

    def exchange(keys="[]"):
        buf = BytesIO()
        book.save(buf)
        r = pm.post(
            root + "/exchange",
            data=dict(
                batch=export.headers["x-batch"],
                request_id=key(),
                submission_id=s,
                accepted=keys,
                revision="R1",
            ),
            files={"file": ("return.xlsx", buf.getvalue())},
        )
        assert r.status_code == 200, r.text
        return r.json()

    assert exchange()["rows"][1]["reason"] == ""
    sheet["I12"] = "edited"
    assert "Protected" in exchange()["rows"][1]["reason"]
    sheet["I12"] = "Check UPS"
    assert exchange('["2"]')["applied"] == [j]
    assert state()["issues"][1]["status"] == "verify"
    assert "Stale" in exchange()["rows"][1]["reason"]
    cmd(pm, "remove", member=uid)
    assert eor.get(root).status_code == 403
    with psycopg.connect(os.environ["TEST_DATABASE_URL"]) as c:
        with pytest.raises(psycopg.Error):
            c.execute("delete from review_event")
    scan = Image.new("RGB", (800, 300), "white")
    ImageDraw.Draw(scan).text((65, 95), "CONTROL PANEL", fill="black", font_size=58)
    buf = BytesIO()
    pdf = Canvas(buf, pagesize=(800, 300))
    pdf.drawImage(ImageReader(scan), 0, 0)
    pdf.save()
    scanid = upload("Scan", buf.getvalue(), s2)
    assert run()
    assert pg(scanid, 1)["ocr"] and pm.get(root + "/search?q=CONTROL").json()


def test_workbook_growth(service):
    app, _, _ = service
    pm = TestClient(app, headers={"X-Review": "1"})
    assert (
        pm.post(
            "/api/login", json={"name": "pm", "password": "local-review"}
        ).status_code
        == 200
    )

    def cmd(**kwargs):
        r = pm.post("/api/command", json={"request_id": str(uuid4()), **kwargs})
        assert r.status_code == 200, r.text
        return r.json()

    p = cmd(action="project", title="Synthetic exchange")["project_id"]
    root = "/api/p/" + p
    sid = pm.get(root).json()["submissions"][0]["id"]
    wb = openpyxl.Workbook()
    sheet = wb.active
    sheet["E3"] = "000012"
    sheet["I11"].font = openpyxl.styles.Font(bold=True)
    sheet.merge_cells("B36:K36")
    sheet.merge_cells("L36:S36")
    sheet["B36"] = "REVIEWER FUNCTIONAL AREA"
    sheet["L36"] = "ACTION CODES / RESOLVE CODES"
    sheet.print_area = "A1:S38"
    sheet.row_dimensions[36].height = 45
    buf = BytesIO()
    wb.save(buf)
    for n in range(1, 41):
        cmd(
            project_id=p,
            action="create",
            submission_id=sid,
            body="=1+2",
            note="Project-wide",
        )
        if n not in [24, 40]:
            continue
        result = pm.post(
            root + "/export",
            data={"submission_id": sid},
            files={"template": ("example.xlsx", buf.getvalue())},
        )
        assert result.status_code == 200, result.text
        out = openpyxl.load_workbook(BytesIO(result.content)).active
        last = n + 10
        assert out["E3"].value == "000012" and out[f"I{last}"].data_type == "s"
        assert out[f"I{last}"].font.bold
        assert (
            out[f"B{last + 2}"].value == "REVIEWER FUNCTIONAL AREA"
            and out.row_dimensions[last + 2].height == 45
        )
        assert f"B{last + 2}:K{last + 2}" in str(out.merged_cells)
        assert f"L{last + 2}:S{last + 2}" in str(out.merged_cells)
        preview = pm.post(
            root + "/exchange",
            data={"submission_id": sid, "request_id": str(uuid4())},
            files={"file": ("history.xlsx", result.content)},
        )
        assert preview.status_code == 200
        entries = preview.json()["rows"]
        assert len(entries) == n and all(not entry["reason"] for entry in entries)
        assert f"$S${last + 4}" in str(out.print_area)
        assert all(
            any(f"{letter}{row}" in v for v in out.data_validations.dataValidation)
            for row in [11, last]
            for letter in "LOR"
        )

    # A historical response must stay visible as context without changing workflow.
    out["D11"] = "Original reviewer"
    out["G11"] = "M-032"
    out["M11"] = "Retain existing equipment"
    out["R11"] = "Y"
    history = BytesIO()
    out.parent.save(history)
    accepted = pm.post(
        root + "/exchange",
        data={"submission_id": sid, "request_id": str(uuid4()), "accepted": '["1"]'},
        files={"file": ("history.xlsx", history.getvalue())},
    )
    assert accepted.status_code == 200
    (imported,) = accepted.json()["applied"]
    state = pm.get(root).json()
    issue = next(i for i in state["issues"] if i["id"] == imported)
    assert issue["status"] == "draft" and not issue["assigned_to"]
    event = next(e for e in state["events"] if e["issue_id"] == imported)
    assert event["visibility"] == "internal"
    source = event["changes"]["source_row"]
    assert source["Reviewer"] == "Original reviewer"
    assert source["Sheets"] == "M-032"
    assert source["Response"] == "Retain existing equipment"
    assert source["Verified"] == "Y"


def test_design_isolation(service):
    app, _, _ = service

    def login(name):
        client = TestClient(app, headers={"X-Review": "1"})
        assert client.post(
            "/api/login", json={"name": name, "password": "local-review"}
        ).is_success
        return client

    pm = login("pm")

    def project():
        return pm.post(
            "/api/command",
            json={
                "action": "project",
                "request_id": str(uuid4()),
                "title": "Drawing " + str(uuid4()),
            },
        ).json()["project_id"]

    pid = project()
    url = "/api/p/" + pid + "/designs"
    for name in ("viewer", "reviewer", "eor"):
        assert pm.post(
            "/api/command",
            json={
                "action": "member",
                "project_id": pid,
                "request_id": str(uuid4()),
                "name": name,
                "role": name,
            },
        ).is_success
    sheet = {
        "id": str(uuid4()),
        "title": "Motor",
        "version": 0,
        "entities": [
            {
                "id": "m",
                "x": 100,
                "y": 100,
                "kind": "symbol",
                "symbol": "motor",
                "layer": "Power",
            }
        ],
    }
    assert pm.post(url, json=sheet).json() == {"version": 1}
    assert pm.post(url, json=sheet).status_code == 409
    doc = pm.get(url + "/" + sheet["id"]).json()
    assert doc["entities"][0]["symbol"] == "motor"
    assert pm.get("/api/p/" + project() + "/designs/" + sheet["id"]).status_code == 404
    assert pm.post(url, json={**doc, "title": " "}).status_code == 422
    assert (
        pm.post(url, json={**doc, "entities": doc["entities"] * 2}).status_code == 422
    )
    assert (
        pm.post(
            url,
            json={
                **doc,
                "entities": [
                    {
                        "id": "w",
                        "kind": "wire",
                        "layer": "Power",
                        "x": 100,
                        "y": 100,
                        "x2": 120,
                        "y2": 120,
                        "a": {"id": "missing", "port": 0},
                    }
                ],
            },
        ).status_code
        == 422
    )
    assert login("reviewer").post(url, json=doc).json() == {"version": 2}
    assert pm.post(url, json=doc).status_code == 409
    for name in ["viewer", "eor"]:
        client = login(name)
        assert client.get(url).status_code == 403
        assert client.post(url, json=doc).status_code == 403


def test_administration_and_discussion(service):
    app, _, _ = service

    def login(name, password="local-review", status=200):
        client = TestClient(app, headers={"X-Review": "1"})
        assert (
            client.post(
                "/api/login", json=dict(name=name, password=password)
            ).status_code
            == status
        )
        return client

    def command(client, action, status=200, **data):
        r = client.post(
            "/api/command", json=dict(action=action, request_id=str(uuid4()), **data)
        )
        assert r.status_code == status, r.text[:400]
        return r.json()

    pm = login("pm")
    viewer = login("viewer")
    path = "/api/admin/users"
    assert viewer.get(path).status_code == 403
    assert viewer.post(path, json={}).status_code == 403
    p = command(pm, "project", title="Discussion")["project_id"]
    root = "/api/p/" + p

    def state(client=pm):
        return client.get(root).json()

    s = state()["submissions"][0]["id"]
    me = pm.get("/api/me").json()["id"]
    assert (
        pm.post(path, json=dict(id=me, display_name="Me", disabled=True)).status_code
        == 403
    )
    password = "Discussions-2027"
    entry = dict(
        username="TeamUser", display_name="Team user", project_id=p, role="reviewer"
    )

    def save(status=200, **fields):
        r = pm.post(path, json={**entry, **fields})
        assert r.status_code == status, r.text
        return r.json()

    save(422, password="short")
    save(403, role="owner", password=password)
    target = save(password=password)["id"]
    save(409, password=password)
    entry.update(id=target, account_version=1, previous_role="reviewer")
    team = login("teamuser", password)
    assert state(team)["role"] == "reviewer"
    assert "password" not in pm.get(path).text
    command(pm, "member", project_id=p, role="eor", name="eor")
    consultant = login("eor")
    assigned = consultant.get("/api/me").json()["id"]

    def create(body):
        return command(
            team,
            "create",
            project_id=p,
            submission_id=s,
            scope="review",
            note="Entire review",
            body=body,
            assigned_to=assigned,
        )["issue_id"]

    first = create("Check the rev")
    second = create("Confirm dates")

    def event(i):
        return next(e for e in state()["events"] if e["issue_id"] == i)

    assert event(first)["changes"]["scope"] == "review"

    def post(client, action, version, reply_to, status=200):
        command(
            client,
            action,
            status,
            project_id=p,
            issue_id=first,
            note="Details",
            version=version,
            reply_to=reply_to,
        )

    post(team, "reply", 1, event(second)["id"], 403)
    post(consultant, "reply", 1, event(first)["id"])
    assert state(consultant)["events"][-1]["changes"]["reply_to"] == event(first)["id"]
    post(pm, "note", 2, event(first)["id"])
    private = state()["events"][-1]["id"]
    post(consultant, "reply", 3, private, 403)
    post(team, "reply", 3, private, 403)
    post(team, "note", 3, private)
    assert private not in consultant.get(root).text
    assert consultant.get(root + "/activity").json()["threads"] == 2
    save(role="viewer")
    assert state(team)["role"] == "viewer"
    post(team, "reply", 4, event(first)["id"], 403)
    save(409, previous_role="viewer")
    entry.update(previous_role="viewer", account_version=2, role="viewer")
    save(disabled=True)
    assert team.get("/api/me").status_code == 401
    login("teamuser", password, 401)
    save(account_version=3, password="Replacement-2027", role="")
    login("teamuser", password, 401)
    team = login("teamuser", "Replacement-2027")
    assert team.get(root).status_code == 403
    assert team.get(root + "/activity").status_code == 403
    save(account_version=4, previous_role=None, role="pm", manager=True)
    assert team.get("/api/me").status_code == 401
    team = login("teamuser", "Replacement-2027")
    assert team.get(path).status_code == 200
    assert state(team)["role"] == "pm"


def test_portfolio_and_markups(service):
    app, run, synthetic = service

    def login(name):
        c = TestClient(app, headers={"X-Review": "1"})
        assert c.post(
            "/api/login", json={"name": name, "password": "local-review"}
        ).is_success
        return c

    pm, reviewer, viewer, external = map(login, ("pm", "reviewer", "viewer", "eor"))

    def command(client, action, status=200, rid=None, **args):
        response = client.post(
            "/api/command",
            json=dict(action=action, request_id=rid or str(uuid4()), **args),
        )
        assert response.status_code == status, response.text[:300]
        return response.json()

    p = command(
        pm,
        "project",
        title="Drain renewal",
        wbs="W-101",
        description="Two pumps",
        budget="950000.50",
        fund="Water",
    )["project_id"]
    root = "/api/p/" + p

    def entry(client):
        return next(
            (x for x in client.get("/api/portfolio").json() if x["id"] == p), None
        )

    assert not entry(viewer)
    for name in ["viewer", "reviewer", "eor"]:
        command(pm, "member", project_id=p, role=name, name=name)
    profile = entry(pm)
    assert profile["wbs"] == "W-101" and profile["budget"] == "950000.50"
    assert entry(external)["description"] is None and entry(external)["budget"] is None
    edit = dict(
        project_id=p,
        profile_version=profile["profile_version"],
        title="Drain facility",
        wbs="W-101",
        fund="Water",
        budget="12400",
        portfolio_stage="Planning",
    )
    command(viewer, "profile", 403, **edit)
    command(pm, "profile", 422, **{**edit, "budget": "-10"})
    command(pm, "profile", **edit)
    command(pm, "profile", 409, **edit)
    assert entry(reviewer)["portfolio_stage"] == "Planning"
    milestone = dict(
        project_id=p, date="2024-04-04", title="Survey", note="Walked the site"
    )
    command(reviewer, "milestone", 403, **milestone)
    command(pm, "milestone", **milestone)
    assert entry(pm)["milestones"][0]["date"] == "2024-04-04"
    assert entry(external)["milestones"] is None
    s = pm.get(root).json()["submissions"][0]["id"]
    upload = pm.post(
        root + "/upload",
        data={"submission_id": s, "slot": "Plans", "request_id": str(uuid4())},
        files={"file": ("plans.pdf", synthetic("Drawings"))},
    )
    assert upload.is_success
    f = upload.json()["file"]
    assert run()
    pg = pm.get(root).json()["pages"][0]["id"]
    url = root + "/markup/" + s + "/" + f
    mark = dict(project_id=p, submission_id=s, file_id=f, page_id=pg)
    ink = dict(
        kind="pen", points=[[80, 80], [200, 90]], size=2, color="#aa2222", rotation=90
    )
    for c in (viewer, external):
        command(c, "markup", 403, **mark, geometry=ink)
    assert external.get(url).status_code == 403
    command(pm, "markup", 422, **mark, geometry={**ink, "points": [[-9999, 0]]})
    command(pm, "markup", 422, **{**mark, "file_id": str(uuid4())}, geometry=ink)
    command(
        pm,
        "markup",
        409,
        **mark,
        geometry={**ink, "kind": "cad", "design_id": str(uuid4()), "design_version": 1},
    )
    rid = str(uuid4())
    a = command(pm, "markup", rid=rid, **mark, geometry=ink)
    assert command(pm, "markup", rid=rid, **mark, geometry=ink) == a
    assert viewer.get(url).json()[0]["geometry"]["points"] == ink["points"]
    change = dict(project_id=p, id=a["id"], version=1, removed=True)
    command(reviewer, "markup_visibility", 409, **change)
    command(pm, "markup_visibility", **change)
    assert not viewer.get(url).json()
    command(pm, "markup_visibility", 409, **change)
    command(pm, "markup_visibility", **{**change, "removed": False, "version": 2})
    assert viewer.get(url).json()[0]["version"] == 3
    patch = dict(**mark, id=a["id"], version=3, geometry={**ink, "color": "#0033dd"})
    command(viewer, "markup_edit", 403, **patch)
    command(reviewer, "markup_edit", 409, **patch)
    command(
        pm, "markup_edit", 422, **{**patch, "geometry": {**ink, "points": [[-4, 1]]}}
    )
    rid = str(uuid4())
    b = command(pm, "markup_edit", rid=rid, **patch)
    assert b["version"] == 4 and b["author_id"] == a["author_id"]
    assert command(pm, "markup_edit", rid=rid, **patch) == b
    command(pm, "markup_edit", 409, **patch)
    assert viewer.get(url).json()[0]["geometry"]["color"] == "#0033dd"


def test_history_and_evidence(service):
    import json

    app, _, _ = service

    def login(name):
        client = TestClient(app, headers={"X-Review": "1"})
        assert client.post(
            "/api/login", json={"name": name, "password": "local-review"}
        ).is_success
        return client

    pm, eor, viewer = map(login, ["pm", "eor", "viewer"])

    def cmd(**data):
        r = pm.post("/api/command", json={"request_id": str(uuid4()), **data})
        assert r.is_success, r.text
        return r.json()

    p = cmd(action="project", title="Synthetic evidence")["project_id"]
    root = "/api/p/" + p
    for name in ["eor", "viewer"]:
        cmd(project_id=p, action="member", name=name, role=name)
    state = pm.get(root).json()
    sid = state["submissions"][0]["id"]
    who = next(m["id"] for m in state["members"] if m["role"] == "eor")

    def book(second):
        wb = openpyxl.Workbook()
        sh = wb.active
        sh.title = "Electrical"
        sh.append(["No.", "Reviewer", "Sheet", "Review comments", "Response"])
        sh.append([1, "A", "E-01", "Check cable", "Pending"])
        if second:
            sh.append([1, "B", "E-02", "Check cable"])
            sh.append([2, "C", "E-03", "=1+1"])
            alt = wb.create_sheet("Mechanical")
            alt.sheet_state = "hidden"
            alt.append(["Observation"])
            alt.append(["Check pump"])
        buf = BytesIO()
        wb.save(buf)
        return buf.getvalue()

    logs = [
        ("files", ("first.xlsx", book(True))),
        ("files", ("other.xlsx", book(False))),
    ]

    def history(keys=(), mapping=None, rid=None, client=pm):
        return client.post(
            root + "/history",
            files=logs,
            data={
                "submission_id": sid,
                "request_id": rid or str(uuid4()),
                "accepted": json.dumps(keys),
                "mapping": json.dumps(mapping or {}),
            },
        )

    assert history(client=eor).status_code == 403
    first = history().json()
    assert (
        len(first["sheets"]) == 3
        and first["sheets"][1]["hidden"]
        and first["sheets"][1]["warning"]
    )
    mapping = {first["sheets"][1]["id"]: "A1"}
    second = history(mapping=mapping).json()
    keys = [r["key"] for r in second["rows"] if not r["reason"]]
    assert len(keys) == 4 and len(second["rows"]) == 5
    assert not pm.get(root).json()["issues"]
    rid = str(uuid4())
    result = history(keys, mapping, rid).json()
    assert len(result["applied"]) == 4 and history(keys, mapping, rid).json() == result
    assert history(keys, mapping).status_code == 409
    assert all(r["reason"] for r in history(mapping=mapping).json()["rows"])
    state = pm.get(root).json()
    assert len(state["issues"]) == 4 and all(
        i["status"] == "draft" for i in state["issues"]
    )
    assert any(
        e["changes"]["source_row"].get("Response") == "Pending" for e in state["events"]
    )
    assert not eor.get(root).json()["issues"]
    d = {
        "project_id": p,
        "request_id": str(uuid4()),
        "action": "create",
        "submission_id": sid,
        "assigned_to": who,
        "body": "Check span",
        "note": "Review",
    }

    def attach(payload, parts, client=pm):
        return client.post(
            "/api/command/files",
            data={"payload": json.dumps(payload)},
            files=[("files", part) for part in parts],
        )

    png = BytesIO()
    Image.new("RGB", (5, 5)).save(png, "PNG")
    files = [("check.png", png.getvalue()), logs[0][1]]
    assert attach(d, [("unsafe.html", b"<html>")]).status_code == 422
    assert attach(d, [("wrong.png", b"<html>")]).status_code == 422
    assert attach(d, [("path/unsafe.txt", b"no")]).status_code == 422
    assert attach(d, [("empty.txt", b"")]).status_code == 413
    assert attach(d, files, viewer).status_code == 403
    saved = attach(d, files)
    assert saved.is_success, saved.text
    i = saved.json()["issue_id"]
    assert attach(d, files).json() == saved.json()
    assert attach(d, [("new.txt", b"new")]).status_code == 409
    public = eor.get(root).json()["events"][0]["attachments"]

    def link(file):
        return root + "/attachments/" + file["id"]

    assert len(public) == 2
    assert eor.get(link(public[0])).content == png.getvalue()
    assert TestClient(app).get(link(public[0])).status_code == 401
    assert (
        viewer.get(link(public[1]) + "?preview=true").json()["sheets"][0]["cells"][3][3]
        == ""
    )
    private = {
        "project_id": p,
        "request_id": str(uuid4()),
        "action": "note",
        "issue_id": i,
        "version": 1,
        "note": "internal",
    }
    assert attach(private, [("secret.txt", b"private")]).is_success
    note = pm.get(root).json()["events"][-1]
    url = link(note["attachments"][0])
    assert pm.get(url).content == b"private"
    assert eor.get(url).status_code == 403 and "secret.txt" not in eor.get(root).text
    assert attach({**private, "request_id": str(uuid4())}, files).status_code == 409
    assert attach(
        {**private, "action": "reply", "version": 2, "request_id": str(uuid4())},
        files,
        eor,
    ).is_success
    cmd(
        action="assign",
        project_id=p,
        issue_id=i,
        version=3,
        assigned_to=next(m["id"] for m in state["members"] if m["role"] == "pm"),
    )
    assert eor.get(link(public[0])).status_code == 403
