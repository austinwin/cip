"""Requires a disposable empty database. Never set TEST_DATABASE_URL to a shared DB."""

from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from uuid import uuid4
import os
import pytest
import psycopg
import openpyxl
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader


@pytest.fixture(scope="module")
def service():
    url = os.environ["TEST_DATABASE_URL"]
    with psycopg.connect(url) as c:
        assert not c.execute("select to_regclass('app_user')").fetchone()[0], (
            "Use an empty test database"
        )
    os.environ.update(REVIEW_DEV="1", DATABASE_URL=url)
    from main import app
    from worker import run
    from fixtures import synthetic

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
    cmd(pm, "seal", submission_id=s)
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
