import hashlib, os, secrets
from pathlib import Path
from uuid import uuid4
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from argon2 import PasswordHasher
from fastapi import HTTPException

dev = os.getenv("REVIEW_DEV") == "1"
ph = PasswordHasher(memory_cost=32768, parallelism=1)
new = lambda: str(uuid4())
digest = lambda b: hashlib.sha256(b).hexdigest()


def db():
    return psycopg.connect(
        os.environ["DATABASE_URL"].replace("postgresql+psycopg://", "postgresql://"),
        row_factory=dict_row,
    )


def one(c, q, *args):
    return c.execute(q, args).fetchone()


def rows(c, q, *args):
    return c.execute(q, args).fetchall()


def need(ok, msg="Access denied", code=403):
    if not ok:
        raise HTTPException(code, msg)


def audit(c, p, u, action, **details):
    c.execute(
        "insert into project_event values(%s,%s,%s,%s,%s,default)",
        (p, new(), u, action, Jsonb(details, dumps=serialize)),
    )


def serialize(obj):
    import json

    return json.dumps(obj, default=str, sort_keys=True, allow_nan=False)


def migrate():
    with db() as c:
        c.execute("select pg_advisory_xact_lock(498701)")
        c.execute("create table if not exists migrations(name text primary key)")
        for path in [Path("schema.sql"), *sorted(Path("migrations").glob("*.sql"))]:
            if one(
                c,
                "insert into migrations values(%s) on conflict do nothing returning name",
                path.name,
            ):
                c.execute(path.read_text().replace("BEGIN;", "").replace("COMMIT;", ""))
        c.execute(
            "insert into settings values('session',%s) on conflict do nothing",
            (secrets.token_hex(32),),
        )
        if dev:
            for name, display in [
                ("pm", "Alex Morgan"),
                ("reviewer", "Dana Park"),
                ("eor", "Riley Chen"),
                ("viewer", "Sam Hill"),
            ]:
                c.execute(
                    "insert into app_user values(%s,'local',%s,%s,%s,%s) on conflict do nothing",
                    (new(), name, display, ph.hash("local-review"), name == "pm"),
                )
        elif os.getenv("ADMIN_PASSWORD") and not one(
            c, "select 1 from app_user where manager"
        ):
            need(len(os.environ["ADMIN_PASSWORD"]) >= 16)
            c.execute(
                "insert into app_user values(%s,'local','admin','Project manager',%s,true)",
                (new(), ph.hash(os.environ["ADMIN_PASSWORD"])),
            )
        return one(c, "select value from settings where name='session'")["value"]


chunk = 1024 * 1024
bucket = os.getenv("S3_BUCKET")


def s3():
    import boto3

    return boto3.client("s3", endpoint_url=os.getenv("S3_ENDPOINT"))


def put(c, key, stream):
    if bucket:
        s3().upload_fileobj(stream, bucket, key)
    else:
        i = 0
        while buf := stream.read(chunk):
            c.execute("insert into blob_chunk values(%s,%s,%s)", (key, i, buf))
            i += 1


def read(c, key, start, end):
    if bucket:
        yield from (
            s3()
            .get_object(Bucket=bucket, Key=key, Range=f"bytes={start}-{end}")["Body"]
            .iter_chunks(chunk)
        )
    else:
        for i in range(start // chunk, end // chunk + 1):
            data = one(
                c, "select data from blob_chunk where key=%s and part=%s", key, i
            )["data"]
            yield data[max(0, start - i * chunk) : end - i * chunk + 1]


def upload(c, p, u, s, slot, name, stream, kind="pdf"):
    h = hashlib.sha256()
    size = 0
    need(
        stream.read(5).startswith(
            {"pdf": b"%PDF-", "glb": b"glTF", "xlsx": b"PK"}[kind]
        ),
        "Invalid file signature",
        422,
    )
    stream.seek(0)
    while buf := stream.read(chunk):
        h.update(buf)
        size += len(buf)
        need(size <= 200 * chunk, "200 MiB maximum", 413)
    f = new()
    key = new()
    c.execute(
        """insert into source_file(project_id,id,file_name,object_key,sha256,bytes,kind,processing,uploaded_by)
 values(%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        (
            p,
            f,
            name,
            key,
            h.hexdigest(),
            size,
            kind,
            "ready" if kind == "xlsx" else "quarantine",
            u,
        ),
    )
    if slot:
        c.execute("insert into package_file values(%s,%s,%s,%s)", (p, s, f, slot))
    stream.seek(0)
    put(c, key, stream)
    audit(c, p, u, "upload", file=f, slot=slot, sha256=h.hexdigest())
    return f


if __name__ == "__main__":
    migrate()
