from datetime import date
from decimal import Decimal

from pydantic import Field

from core import audit, need, one, rows
from design import Strict
from issues import require_text


class Profile(Strict):
    title: str = Field(min_length=1, max_length=240)
    description: str = Field("", max_length=5000)
    wbs: str = Field("", max_length=100)
    fund: str = Field("", max_length=200)
    budget: Decimal | None = Field(None, ge=0, max_digits=16, decimal_places=2)
    lead_id: str = ""
    portfolio_stage: str = Field("", max_length=100)


def save(c, p, user, d, initial=False):
    values = {k: d.get(k, "") for k in Profile.model_fields}
    values["budget"] = None if d.get("budget") in ("", None) else d["budget"]
    profile = Profile.model_validate(values)
    if profile.lead_id:
        need(
            one(
                c,
                """select 1 from membership m join app_user a on user_id=a.id
              where project_id=%s and user_id=%s and role='pm' and active and not disabled""",
                p,
                profile.lead_id,
            ),
            "Choose an active project manager",
            422,
        )
    row = one(
        c,
        """update project set title=%s,wbs=%s,description=%s,fund=%s,budget=%s,lead_id=%s,portfolio_stage=%s,
             profile_version=profile_version+1 where id=%s and profile_version=%s returning profile_version""",
        require_text(profile.title),
        profile.wbs.strip(),
        profile.description.strip(),
        profile.fund.strip(),
        profile.budget,
        profile.lead_id or None,
        profile.portfolio_stage.strip() or None,
        p,
        1 if initial else d["profile_version"],
    )
    need(row, "The project changed. Reopen its details before saving.", 409)
    audit(
        c,
        p,
        user,
        "profile",
        version=row["profile_version"],
        fields=profile.model_dump(mode="json"),
    )


def milestone(c, p, user, d):
    title = require_text(d["title"])
    note = d.get("note", "").strip()
    need(
        len(title) <= 180 and len(note) <= 4000,
        "Shorten the milestone title or note",
        422,
    )
    audit(
        c,
        p,
        user,
        "milestone",
        title=title,
        date=date.fromisoformat(d["date"]).isoformat(),
        note=note,
    )


def directory(c, user):
    return rows(
        c,
        """select p.id,p.title,m.role,p.wbs,
        case when m.role<>'eor' then p.description end as description,
        case when m.role<>'eor' then p.fund end as fund,
        case when m.role<>'eor' then p.budget::text end as budget,
        case when m.role<>'eor' then p.portfolio_stage end as portfolio_stage,
        case when m.role<>'eor' then p.profile_version end as profile_version,
        case when m.role<>'eor' then p.lead_id end as lead_id,
        case when m.role<>'eor' then (
          select jsonb_agg(jsonb_build_object('id',a.id,'name',a.display_name)
           order by (a.id=p.lead_id) desc nulls last,a.display_name,a.id)
          from membership pm join app_user a on a.id=pm.user_id where pm.project_id=p.id
            and pm.active and not a.disabled and pm.role='pm') end as managers,
        (select count(*) from issue i where i.project_id=p.id and i.status not in ('closed','withdrawn')
         and (m.role<>'eor' or (i.assigned_to=m.user_id and i.status<>'draft'))) as outstanding,
        (select jsonb_agg(jsonb_build_object('title',s.stage||' · Rev '||s.revision,'stage',s.stage,
           'date',s.created_at::date,'note','Submission opened') order by s.created_at desc)
           from submission s where s.project_id=p.id and (m.role<>'eor' or exists (
             select 1 from issue i where i.project_id=p.id and i.origin_id=s.id and i.assigned_to=m.user_id and i.status<>'draft'
           ) or exists (select 1 from package_file pf join released r using(project_id,file_id)
               where pf.project_id=p.id and pf.submission_id=s.id and r.user_id=m.user_id))) as submissions,
        case when m.role<>'eor' then (select jsonb_agg(changes order by recorded_at desc)
            from project_event where project_id=p.id and action='milestone') end as milestones
        from project p join membership m on p.id=m.project_id
        where m.user_id=%s and m.active order by lower(p.title),p.id""",
        user,
    )
