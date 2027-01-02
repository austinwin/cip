"""Small review attachments share the event's transaction, visibility and lifetime."""

import hashlib
import re
from io import BytesIO
from urllib.parse import quote

from fastapi.responses import Response
from PIL import Image

from core import need, new, one
from exchange import safe_book

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
TYPES = {
    "pdf": "application/pdf",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "txt": "text/plain",
    "csv": "text/csv",
    "xlsx": XLSX,
}


def validate(files):
    need(1 <= len(files) <= 5, "Attach up to 5 files", 422)
    parts = []
    remaining = 20 << 20
    for file in files:
        name = (file.filename or "").strip()
        mime = TYPES.get(name.rsplit(".", 1)[-1].lower())
        need(
            mime
            and "." in name
            and len(name) <= 180
            and not re.search(r"[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]", name),
            "Use a PDF, PNG, JPEG, XLSX, UTF-8 TXT or CSV with a short filename",
            422,
        )
        data = file.file.read(min(10 << 20, remaining) + 1)
        remaining -= len(data)
        need(
            data and len(data) <= 10 << 20 and remaining >= 0,
            "Use nonempty attachments up to 10 MB each and 20 MB total",
            413,
        )
        try:
            if mime.startswith("image/"):
                with Image.open(BytesIO(data), formats=["PNG", "JPEG"]) as img:
                    need(
                        Image.MIME[img.format] == mime
                        and img.width * img.height <= 25000000,
                        "Use a matching image up to 25 megapixels",
                        422,
                    )
                    img.verify()
            elif mime == "application/pdf":
                need(
                    data.startswith(b"%PDF-") and b"%%EOF" in data[-2048:],
                    "Invalid PDF",
                    422,
                )
            elif mime == XLSX:
                safe_book(BytesIO(data)).close()
            else:
                need(b"\x00" not in data, "Expected UTF-8 text", 422)
                data.decode("utf-8")
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
            need(False, "Invalid attachment or encoding", 422)
        parts.append((name, mime, data))
    return parts


def fingerprint(parts):
    return [
        (name, mime, hashlib.sha256(data).hexdigest()) for name, mime, data in parts
    ]


def store(c, p, rid, result, parts):
    event = one(
        c,
        "select id from review_event where project_id=%s and issue_id=%s and request_id=%s",
        p,
        result["issue_id"],
        rid,
    )
    for pos, part in enumerate(parts):
        c.execute(
            "insert into review_attachment values (%s,%s,%s,%s,%s,%s,%s)",
            (p, new(), event["id"], pos, *part),
        )


def download(c, p, u, role, file_id, preview):
    f = one(
        c,
        """select a.filename,a.media_type,a.content from review_attachment a
        join review_event e on (e.project_id,e.id)=(a.project_id,a.event_id)
        join issue i on (i.project_id,i.id)=(e.project_id,e.issue_id)
        where a.project_id=%s and a.id=%s and
        (not %s or (i.assigned_to=%s and i.status<>'draft' and e.visibility='shared'))""",
        p,
        file_id,
        role == "eor",
        u,
    )
    need(f)
    if preview:
        need(f["media_type"] == XLSX, "Expected workbook", 422)
        book = safe_book(BytesIO(f["content"]))
        # A bounded read-only grid. Never send executable formulas, links or HTML.
        sheets = []
        for sheet in book.worksheets[:10]:
            cells = [
                [
                    str(cell.value)[:160]
                    if cell.value is not None and cell.data_type != "f"
                    else ""
                    for cell in row
                ]
                for row in sheet.iter_rows(
                    max_row=min(60, sheet.max_row), max_col=min(20, sheet.max_column)
                )
            ]
            sheets.append({"title": sheet.title, "cells": cells})
        return {"sheets": sheets}
    return Response(
        f["content"],
        media_type=f["media_type"],
        headers={
            "Content-Disposition": "attachment; filename*=UTF-8''"
            + quote(f["filename"], safe="")
        },
    )
