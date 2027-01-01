"""Lease one file at a time. The parser process has no DB or object store credentials."""

import sys, os, json, time, tempfile, subprocess, base64, io, re, struct, traceback


def parse(path):
    import resource

    resource.setrlimit(resource.RLIMIT_CPU, (600, 605))
    if sys.platform == "linux":
        resource.setrlimit(resource.RLIMIT_AS, (768 << 20, 768 << 20))
    if sys.argv[2] == "glb":
        with open(path, "rb") as f:
            magic, version, size, n, t = struct.unpack("<4sIIII", f.read(20))
            if (
                magic != b"glTF"
                or version != 2
                or size != os.path.getsize(path)
                or n > 8 << 20
                or t != 0x4E4F534A
            ):
                raise ValueError()
            data = json.loads(f.read(n))
            if (
                not data.get("meshes")
                or '"uri"' in json.dumps(data)
                or data.get("extensionsUsed")
            ):
                raise ValueError()
            print("0")
            return
    import pypdfium2 as pdf
    from pypdf import PdfReader

    r = PdfReader(path)
    if (
        r.is_encrypted
        or r.attachments
        or "/OpenAction" in r.root_object
        or "/AA" in r.root_object
        or ("/Names" in r.root_object and "/JavaScript" in r.root_object["/Names"])
    ):
        raise ValueError()
    doc = pdf.PdfDocument(path)
    if not 0 < len(doc) <= 5000:
        raise ValueError()
    print(len(doc), flush=True)
    for i in range(len(doc)):
        page = doc[i]
        raw = r.pages[i]
        view = list(map(float, raw.cropbox))
        view = [
            (max if j < 2 else min)(v, float(raw.mediabox[j]))
            for j, v in enumerate(view)
        ]
        label = doc.get_page_label(i) or str(i + 1)
        text = page.get_textpage().get_text_bounded().replace("\x00", "")[:150000]
        w, h = page.get_size()
        if min(w, h) <= 0:
            raise ValueError()
        ocr = not text.strip()
        if ocr:
            img = page.render(scale=min(3, 2400 / max(w, h))).to_pil()
            buf = io.BytesIO()
            img.save(buf, "PNG")
            text = subprocess.run(
                ["tesseract", "stdin", "stdout"],
                input=buf.getvalue(),
                capture_output=True,
                timeout=35,
                check=True,
            ).stdout.decode()[:150000]
        thumb = io.BytesIO()
        page.render(scale=192 / max(w, h)).to_pil().convert("RGB").save(
            thumb, "JPEG", quality=78
        )
        match = re.search(
            r"\b(?:SHEET\s*[:#]?\s*)?([A-Z]{1,4}-\d+[A-Z]?)\b", label + " " + text
        )
        print(
            json.dumps(
                [
                    i + 1,
                    match[1] if match else None,
                    label,
                    view,
                    raw.rotation % 360,
                    float(raw.user_unit),
                    text,
                    base64.b64encode(thumb.getvalue()).decode(),
                    ocr,
                ]
            ),
            flush=True,
        )
        page.close()


def run():
    from core import db, one, new, read, Jsonb

    with db() as c:
        job = one(
            c,
            """update source_file set lease=now()+interval '3 minutes',attempts=attempts+1
  where id=(select id from source_file where processing in ('quarantine','indexing') and (lease is null or lease<now()) order by uploaded_at for update skip locked limit 1) returning *""",
        )
    if not job:
        return False
    p, f = job["project_id"], job["id"]
    try:
        if job["attempts"] > 3:
            raise ValueError()
        with tempfile.NamedTemporaryFile() as tmp, db() as c:
            for b in read(c, job["object_key"], 0, job["bytes"] - 1):
                tmp.write(b)
            tmp.flush()
            with subprocess.Popen(
                [sys.executable, __file__, tmp.name, job["kind"]],
                stdout=subprocess.PIPE,
                env={"PATH": os.environ["PATH"], "OMP_THREAD_LIMIT": "1"},
            ) as proc:
                total = int(proc.stdout.readline())
                c.execute(
                    "update source_file set pages=%s,processing='indexing' where project_id=%s and id=%s",
                    (total, p, f),
                )
                c.commit()
                count = 0
                for line in proc.stdout:
                    i, sheet, label, view, rot, unit, text, thumb, ocr = json.loads(
                        line
                    )
                    c.execute(
                        """insert into pdf_page(project_id,id,file_id,page_no,sheet_no,printed_label,pdf_view,rotation,user_unit,plain_text,thumbnail,raw_label,ocr)
     values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) on conflict do nothing""",
                        (
                            p,
                            new(),
                            f,
                            i,
                            sheet,
                            label,
                            Jsonb(view),
                            rot,
                            unit,
                            text,
                            base64.b64decode(thumb),
                            label,
                            ocr,
                        ),
                    )
                    count += 1
                    if i % 10 == 0 or ocr:
                        c.execute(
                            "update source_file set lease=now()+interval '3 minutes' where project_id=%s and id=%s",
                            (p, f),
                        )
                        c.commit()
                if proc.wait() or total != count:
                    raise ValueError()
            c.execute(
                "update source_file set processing='ready',lease=null,error=null where project_id=%s and id=%s",
                (p, f),
            )
    except Exception:
        traceback.print_exc()
        with db() as c:
            c.execute(
                """update source_file set processing=case when attempts>=3 then 'failed' else 'quarantine' end,
   error='Cannot process file. Check format, encryption or resource limits.',lease=now()+interval '3 seconds' where project_id=%s and id=%s""",
                (p, f),
            )
    return True


if __name__ == "__main__":
    if len(sys.argv) > 1:
        parse(sys.argv[1])
    else:
        while True:
            try:
                if not run():
                    time.sleep(1)
            except Exception:
                traceback.print_exc()
                time.sleep(3)
