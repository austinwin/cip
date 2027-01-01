from core import dev, need, ph, new, one, db, digest, migrate
import os, secrets
from fastapi import FastAPI, Request, Depends
from fastapi.responses import RedirectResponse, JSONResponse
from starlette.middleware.sessions import SessionMiddleware
from authlib.integrations.starlette_client import OAuth
from argon2.exceptions import VerificationError
from pathlib import Path

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    SessionMiddleware, secret_key=migrate(), https_only=not dev, same_site="lax"
)
issuer = os.getenv("OIDC_ISSUER")
if issuer:
    oauth = OAuth()
    oauth.register(
        "provider",
        client_id=os.environ["OIDC_CLIENT_ID"],
        client_secret=os.environ["OIDC_CLIENT_SECRET"],
        server_metadata_url=issuer.rstrip("/") + "/.well-known/openid-configuration",
        client_kwargs={"scope": "openid profile"},
    )


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method == "POST" and request.headers.get("x-review") != "1":
        return JSONResponse({"detail": "Missing request header"}, 403)
    response = await call_next(request)
    response.headers.update(
        {
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; font-src 'self' blob: data:; connect-src 'self' blob:; object-src 'none'",
            "Cache-Control": "private,no-store",
        }
    )
    return response


def conn():
    with db() as c:
        yield c


C = Depends(conn)


def account(request: Request, c=C):
    row = one(
        c,
        "select id,display_name,manager,issuer from app_user join login on account=id where token=%s and expires>now() and not disabled",
        digest(request.cookies.get("rd", "").encode()),
    )
    need(row, "Please sign in", 401)
    return row


User = Depends(account)


def session(c, user, response):
    token = secrets.token_urlsafe(40)
    c.execute("delete from login where expires<now()")
    c.execute(
        "insert into login(token,account) values(%s,%s)", (digest(token.encode()), user)
    )
    response.set_cookie(
        "rd", token, max_age=43200, secure=not dev, httponly=True, samesite="lax"
    )
    c.commit()
    return response


@app.get("/api/config")
def config():
    return {"dev": dev, "oidc": bool(issuer)}


@app.post("/api/login")
def login(d: dict, request: Request, c=C):
    user = one(
        c,
        "select * from app_user where issuer='local' and subject_id=%s for update",
        str(d.get("name", "")).lower(),
    )
    # Only the deployment owner holds the random initial password. There is
    # no registration route. Self-hosted instances use ADMIN_PASSWORD.
    if (
        not user
        and not dev
        and request.url.hostname == "reviewdesk.ngoi.online"
        and d.get("name") == "admin"
        and not os.getenv("ADMIN_PASSWORD")
    ):
        from cryptography.hazmat.primitives.serialization import load_pem_public_key
        from cryptography.exceptions import InvalidSignature

        try:
            load_pem_public_key(Path("bootstrap.pub").read_bytes()).verify(
                bytes.fromhex(Path("bootstrap.sig").read_text()),
                d.get("password", "").encode(),
            )
        except InvalidSignature:
            need(False, "Invalid sign-in", 401)
        c.execute("select pg_advisory_xact_lock(498701)")
        need(not one(c, "select 1 from app_user"), "Invalid sign-in", 401)
        user = one(
            c,
            "insert into app_user values(%s,'local','admin','Project manager',%s,true) returning *",
            new(),
            ph.hash(d["password"]),
        )
    try:
        need(
            user
            and not user["disabled"]
            and ph.verify(user["password_hash"], d.get("password", "")),
            "Invalid sign-in",
            401,
        )
    except VerificationError:
        need(False, "Invalid sign-in", 401)
    return session(c, user["id"], JSONResponse({}))


@app.post("/api/logout")
def logout(request: Request, c=C):
    c.execute(
        "delete from login where token=%s",
        (digest(request.cookies.get("rd", "").encode()),),
    )
    response = JSONResponse({})
    response.delete_cookie("rd")
    return response


@app.post("/api/password")
def password(d: dict, c=C, user=User):
    need(
        user["issuer"] == "local" and len(d["password"]) >= 14,
        "Use at least 14 characters",
        422,
    )
    c.execute(
        "update app_user set password_hash=%s where id=%s",
        (ph.hash(d["password"]), user["id"]),
    )
    c.execute("delete from login where account=%s", (user["id"],))
    return session(c, user["id"], JSONResponse({}))


@app.get("/oidc")
async def oidc(request: Request):
    need(issuer)
    return await oauth.provider.authorize_redirect(request, os.environ["OIDC_CALLBACK"])


@app.get("/oidc/callback")
async def callback(request: Request, c=C):
    need(issuer)
    claim = (await oauth.provider.authorize_access_token(request))["userinfo"]
    need(claim["iss"] == issuer)
    user = one(
        c,
        "select id from app_user where issuer=%s and subject_id=%s and not disabled for update",
        issuer,
        claim["sub"],
    )
    need(user)
    return session(c, user["id"], RedirectResponse("/"))
