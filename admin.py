"""Account administration is distinct from membership in individual projects."""

from uuid import UUID

from fastapi import APIRouter

from auth import C, User, issuer
from core import Jsonb, audit, need, new, one, ph, rows
from issues import require_text

router = APIRouter(prefix="/api/admin")
roles = ("pm", "reviewer", "eor", "viewer")


def membership(c, p, actor, target, role):
    need(role in (*roles, None) and str(actor) != str(target))
    if role:
        c.execute(
            """insert into membership values(%s,%s,%s,true)
               on conflict(project_id,user_id) do update set active=true,role=excluded.role""",
            (p, target, role),
        )
    else:
        c.execute(
            "update membership set active=false where project_id=%s and user_id=%s",
            (p, target),
        )
    if role != "eor":
        c.execute(
            "delete from released where project_id=%s and user_id=%s", (p, target)
        )
    audit(c, p, actor, "member" if role else "remove", member=target, role=role)


@router.get("/users")
def directory(c=C, user=User):
    need(user["manager"])
    return rows(
        c,
        """select id,display_name,subject_id as username,manager,disabled,
      issuer='local' as local, account_version,
      coalesce((select jsonb_object_agg(project_id::text,role) from membership
      where user_id=a.id and active and project_id in (select project_id from membership where user_id=%s and active and role='pm')),'{}') as roles
      from app_user a order by lower(display_name),subject_id""",
        user["id"],
    )


@router.post("/users")
def manage(d: dict, c=C, user=User):
    need(user["manager"])
    actor = user["id"]
    c.execute("select pg_advisory_xact_lock(498702)")
    need(
        one(c, "select 1 from app_user where id=%s and manager and not disabled", actor)
    )
    name = require_text(d["display_name"])
    password = d.get("password", "")
    manager, disabled = d.get("manager", False), d.get("disabled", False)
    need(
        type(manager) is bool and type(disabled) is bool and len(name) <= 100,
        "Check account details",
        422,
    )
    p = UUID(d["project_id"]) if d.get("project_id") else None
    role = d.get("role") or None
    if p:
        need(one(c, "select 1 from project where id=%s for update", p))
    existing = d.get("id")
    target = UUID(existing) if existing else UUID(new())
    need(target != actor, "Use Account to manage your own sign-in", 403)
    if p:
        current = one(
            c,
            "select role from membership where user_id=%s and project_id=%s and active",
            target,
            p,
        )
        need(
            (current or {}).get("role") == d.get("previous_role"),
            "Project access changed. Reopen user management.",
            409,
        )
    change = dict(
        manager=manager,
        disabled=disabled,
        created=not existing,
        password_changed=bool(password),
    )
    if existing:
        old = one(c, "select * from app_user where id=%s for update", target)
        need(
            old and old["account_version"] == d["account_version"],
            "Account changed. Reopen user management.",
            409,
        )
        provider = old["issuer"]
        if disabled or manager != old["manager"] or password:
            c.execute("delete from login where account=%s", (target,))
    else:
        provider = issuer if d.get("oidc") else "local"
        need(provider)
        subject = require_text(d["username"])
        need(len(subject) <= 255, "Username too long", 422)
        if provider == "local":
            subject = subject.lower()
        need(
            not one(
                c,
                "select 1 from app_user where issuer=%s and subject_id=%s",
                provider,
                subject,
            ),
            "Username already in use",
            409,
        )
        c.execute(
            "insert into app_user(id,issuer,subject_id,display_name,account_version) values(%s,%s,%s,%s,0)",
            (target, provider, subject, name),
        )
    if password or (not existing and provider == "local"):
        need(
            provider == "local"
            and isinstance(password, str)
            and 14 <= len(password) <= 512,
            "Use a password of 14–512 characters",
            422,
        )
        c.execute(
            "update app_user set password_hash=%s where id=%s",
            (ph.hash(password), target),
        )
    c.execute(
        """update app_user set display_name=%s,manager=%s,disabled=%s,account_version=account_version+1 where id=%s""",
        (name, manager, disabled, target),
    )
    if p and (current or {}).get("role") != role:
        # Project audit actors must themselves be members. Do not silently enroll admins.
        need(
            one(
                c,
                "select 1 from membership where project_id=%s and user_id=%s and active and role='pm'",
                p,
                actor,
            )
        )
        membership(c, p, actor, target, role)
    if disabled:
        need(
            not one(
                c,
                """select 1 from membership m where m.user_id=%s and m.role='pm' and m.active and not exists
          (select 1 from membership n join app_user a on a.id=n.user_id where n.project_id=m.project_id and n.active and n.role='pm' and not a.disabled)""",
                target,
            ),
            "Assign another project manager before disabling this account",
            409,
        )
    c.execute(
        "insert into account_event(id,actor,target,changes) values(%s,%s,%s,%s)",
        (new(), actor, target, Jsonb(change)),
    )
    c.commit()
    return {"id": target}
