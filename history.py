"""Import selected cells from multiple logs. Consultant returns use exchange.py."""

import hashlib
import re

from openpyxl.utils import column_index_from_string, get_column_letter

from core import audit, need, new, one, rows
from exchange import headers, safe_book
from issues import issue


def normalize(name):
    return re.sub(r"[^a-z0-9]", "", str(name or "").lower())


fields = {normalize(h): h for h in headers}
fields.update(
    {
        "comments": "Comment",
        "reviewcomment": "Comment",
        "reviewcomments": "Comment",
        "reviewercomment": "Comment",
        "reviewercomments": "Comment",
        "commentdescription": "Comment",
        "commenttext": "Comment",
        "commentno": "No.",
        "number": "No.",
        "id": "No.",
        "commentid": "No.",
        "reviewername": "Reviewer",
        "author": "Reviewer",
        "reviewedby": "Reviewer",
        "discipline": "Area",
        "functionalarea": "Area",
        "reviewerfunctionalarea": "Area",
        "drawing": "Sheets",
        "sheet": "Sheets",
        "sheetno": "Sheets",
        "drawingno": "Sheets",
        "sheetnumber": "Sheets",
        "drawingnumber": "Sheets",
        "sheetnos": "Sheets",
        "actioncode": "Action",
        "eorresponse": "Response",
        "responsecomments": "Response",
        "responseby": "Responder",
        "responsibleparty": "Responsible",
    }
)


def heading(row):
    return [
        j
        for j, cell in enumerate(row, 1)
        if fields.get(normalize(cell.value)) == "Comment"
    ]


def scan(ws, book, name, override, seen):
    sid = book + "-" + str(ws.parent.index(ws))
    info = {
        "id": sid,
        "workbook": name,
        "title": ws.title,
        "hidden": ws.sheet_state != "visible",
        "eligible": 0,
        "excluded": 0,
    }
    col = None
    need(isinstance(override, (str, type(None))), "Expected a header cell", 422)
    if override:
        match = re.fullmatch(r"([A-Z]{1,2})([1-9][0-9]{0,3})", override.strip().upper())
        need(match, "Enter the header cell, such as I10", 422)
        col = column_index_from_string(match[1])
        start = int(match[2])
        need(
            col <= ws.max_column and start <= ws.max_row,
            "Header outside the worksheet",
            422,
        )
    else:
        for start, row in enumerate(ws.iter_rows(max_row=min(100, ws.max_row)), 1):
            options = heading(row)
            if options:
                if len(options) == 1:
                    col = options[0]
                break
    if not col:
        info["warning"] = "Choose the comment header cell or leave this sheet out."
        return info, []
    info["cell"] = get_column_letter(col) + str(start)
    header = ws[start]
    labels = {}
    for cell in header:
        if cell.column == col:
            continue
        label = fields.get(normalize(cell.value))
        if not label or label == "Comment" or label in labels.values():
            label = (
                f"{get_column_letter(cell.column)} · {str(cell.value or 'Value')[:120]}"
            )
        labels[cell.column] = label
    # The city combined comments log has fixed positions and sometimes merged headers.
    if (
        start == 10
        and col == 9
        and ws.max_column >= 19
        and not override
        and (labels.get(3) == "No." or labels.get(4) == "Reviewer")
    ):
        for idx, h in enumerate(headers, 2):
            if (
                idx != col
                and labels[idx].startswith(get_column_letter(idx) + " · ")
                and h not in labels.values()
            ):
                labels[idx] = h
    result = []
    for n, row in enumerate(ws.iter_rows(min_row=start + 1), start + 1):
        if not any(c.value is not None for c in row):
            continue
        cell = row[col - 1]
        text = str(cell.value) if cell.value is not None else ""
        key = hashlib.sha256(f"{sid}-{cell.coordinate}".encode()).hexdigest()
        reason = ""
        if key in seen:
            reason = "Already imported"
        elif not text.strip():
            reason = "No comment in this column"
        elif cell.data_type in ("e", "f"):
            reason = "Replace the error or formula with a value"
        elif len(text.strip()) > 10000:
            reason = "Over 10,000 characters"
        elif text == header[col - 1].value and all(
            a.value == b.value for a, b in zip(header, row)
        ):
            reason = "Repeated header"
        source = {
            labels[c.column]: str(c.value)
            for c in row
            if c.column != col and c.value is not None
        }
        source.update(
            Workbook=name, Worksheet=ws.title, Row=str(n), Cell=cell.coordinate
        )
        result.append({"key": key, "source": source, "comment": text, "reason": reason})
        info["excluded" if reason else "eligible"] += 1
        seen.add(key)
    return info, result


def history(c, p, u, s, files, digests, overrides, accepted, rid):
    need(
        isinstance(overrides, dict)
        and isinstance(accepted, list)
        and len(set(accepted)) == len(accepted),
        "Invalid selection",
        422,
    )
    seen = {
        r["source_key"]
        for r in rows(
            c,
            "select source_key from imported_comment where project_id=%s and submission_id=%s",
            p,
            s,
        )
    }
    preview = []
    sheets = []
    for file, digest in zip(files, digests):
        book = safe_book(file.file)
        for ws in book.worksheets:
            need(
                ws.max_row <= 5000 and ws.max_column <= 100,
                "Each worksheet must fit within 5,000 rows and 100 columns",
                422,
            )
            sid = digest + "-" + str(book.index(ws))
            info, entries = scan(ws, digest, file.filename, overrides.get(sid), seen)
            sheets.append(info)
            preview.extend(entries)
            need(
                len(preview) <= 10000 and len(sheets) <= 100,
                "Split the import into smaller batches (10,000 rows and 100 sheets)",
                413,
            )
        book.close()
    if not accepted:
        return {
            "sheets": sheets,
            "rows": [
                {
                    "key": r["key"],
                    "comment": r["comment"],
                    "reason": r["reason"],
                    "number": r["source"].get("No."),
                    "area": r["source"].get("Area"),
                    "reviewer": r["source"].get("Reviewer"),
                    "sheet": r["source"].get("Sheets"),
                    "origin": " · ".join(
                        r["source"][k] for k in ("Workbook", "Worksheet", "Cell")
                    ),
                }
                for r in preview
            ],
        }
    keys = set(accepted)
    ready = [r for r in preview if not r["reason"] and r["key"] in keys]
    need(
        len(ready) == len(keys),
        "Selection has changed. Preview again to check already imported rows.",
        409,
    )
    number = one(
        c, "select coalesce(max(number),0)+1 n from issue where project_id=%s", p
    )["n"]
    applied = []
    for idx, r in enumerate(ready):
        src = r["source"]
        result = issue(
            c,
            p,
            u,
            "pm",
            {
                "action": "historical",
                "submission_id": s,
                "body": r["comment"],
                "area": src.get("Area"),
                "note": f"Imported from {src['Workbook']} · {src['Worksheet']} · {src['Cell']}",
            },
            new(),
            number + idx,
            source_row=src,
        )
        c.execute(
            "insert into imported_comment values(%s,%s,%s,%s)",
            (p, s, r["key"], result["issue_id"]),
        )
        applied.append(str(result["issue_id"]))
    audit(c, p, u, "import", issues=applied, request=str(rid))
    return {"applied": applied}
