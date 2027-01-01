import { useState, useEffect, useRef } from "react";
import {
  ArrowUpRight,
  Building2,
  CalendarPlus,
  History,
  Search,
  Pencil,
  ChevronRight,
  Plus,
  X,
  FolderKanban,
} from "lucide-react";
import { api, uid } from "./types";
import "./portfolio.css";

type Event = { title: string; date: string; note: string; stage?: string };
type Project = {
  id: string;
  title: string;
  description: string;
  wbs: string;
  role: string;
  fund: string;
  budget: string;
  portfolio_stage: string;
  profile_version: number;
  lead_id: string;
  managers: { id: string; name: string }[] | null;
  outstanding: number;
  submissions: Event[] | null;
  milestones: Event[] | null;
};
const stage = (p: Project) =>
  p.portfolio_stage || p.submissions?.[0]?.stage || "Unspecified";
const dollars = (v: string) =>
  v != null
    ? Number(v).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "—";
const timeline = (p: Project) =>
  [...(p.milestones || []), ...(p.submissions || [])].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
const date = (v: string) =>
  new Date(v + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export function ProjectFields({ p }: { p?: Project }) {
  return (
    <>
      <label>
        Description
        <textarea
          aria-label="Description"
          name="description"
          maxLength={5000}
          defaultValue={p?.description}
          placeholder="Scope and location"
        />
      </label>
      <div className="projectFields">
        <label>
          WBS number
          <input name="wbs" maxLength={100} defaultValue={p?.wbs} />
        </label>
        <label>
          Fund
          <input
            name="fund"
            maxLength={200}
            defaultValue={p?.fund}
            placeholder="Funding source"
          />
        </label>
        <label>
          Budget (USD)
          <input
            type="number"
            min="0"
            step="0.01"
            name="budget"
            defaultValue={p?.budget ?? ""}
          />
        </label>
        {p && (
          <>
            <label>
              Project manager
              <select name="lead_id" defaultValue={p.lead_id || ""}>
                {p.managers?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Portfolio stage
              <input
                name="portfolio_stage"
                maxLength={100}
                defaultValue={p.portfolio_stage || ""}
                placeholder={
                  "Follow submission · " + (p.submissions?.[0]?.stage || "")
                }
              />
            </label>
          </>
        )}
      </div>
    </>
  );
}
function Details({
  p,
  close,
  reload,
  open,
}: {
  p: Project;
  close: () => void;
  reload: () => Promise<void>;
  open: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, edit] = useState(""),
    [error, fail] = useState(""),
    [saving, busy] = useState(false);
  const pending = useRef({ key: "", id: "" });
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = {
      ...Object.fromEntries(new FormData(e.currentTarget)),
      project_id: p.id,
      profile_version: p.profile_version,
      action: mode,
    };
    const key = JSON.stringify(data);
    if (pending.current.key !== key) pending.current = { key, id: uid() };
    busy(true);
    fail("");
    try {
      await api("command", { ...data, request_id: pending.current.id });
      await reload();
      pending.current.key = "";
      edit("");
    } catch (e: any) {
      fail(e.message);
    } finally {
      busy(false);
    }
  }
  return (
    <dialog
      className="projectDrawer"
      ref={ref}
      aria-label="Project details"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="row">
          <FolderKanban size={17} />
          <strong>{p.wbs || "Project details"}</strong>
          <span />
          <button aria-label="Close project details" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <h2>{p.title}</h2>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        {mode ? (
          <form className="stack" onSubmit={save}>
            {mode === "profile" ? (
              <>
                <label>
                  Project title
                  <input
                    name="title"
                    required
                    maxLength={240}
                    defaultValue={p.title}
                  />
                </label>
                <ProjectFields p={p} />
                <small>
                  Leave the portfolio stage blank to follow the latest
                  submission. Assign manager roles in Team.
                </small>
              </>
            ) : (
              <>
                <label>
                  Milestone
                  <input
                    autoFocus
                    required
                    name="title"
                    maxLength={180}
                    placeholder="Design kickoff"
                  />
                </label>
                <label>
                  Date
                  <input name="date" type="date" required />
                </label>
                <label>
                  Notes
                  <textarea name="note" maxLength={4000} />
                </label>
                <small>
                  This adds a permanent entry to the project timeline.
                </small>
              </>
            )}
            <div className="row">
              <span />
              <button
                type="button"
                onClick={() => {
                  edit("");
                  fail("");
                }}
              >
                Cancel
              </button>
              <button disabled={saving} className="primary">
                {mode === "profile" ? "Save project" : "Record milestone"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <p>{p.description}</p>
            <div className="row">
              <button className="primary" onClick={open}>
                Open review
                <ArrowUpRight size={16} />
              </button>
              {p.role === "pm" && (
                <button className="outline" onClick={() => edit("profile")}>
                  <Pencil size={15} />
                  Edit project
                </button>
              )}
            </div>
            <dl>
              {[
                ["Stage", stage(p)],
                ["Open comments", p.outstanding],
                ...(p.role === "eor"
                  ? []
                  : [
                      ["Project manager", p.managers?.[0]?.name],
                      ["WBS number", p.wbs],
                      ["Fund", p.fund],
                      ["Budget", dollars(p.budget)],
                    ]),
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v === "" || v == null ? "—" : v}</dd>
                </div>
              ))}
            </dl>
            <div className="row">
              <h3>Project timeline</h3>
              <span />
              {p.role === "pm" && (
                <button className="blue" onClick={() => edit("milestone")}>
                  <CalendarPlus size={16} />
                  Add milestone
                </button>
              )}
            </div>
            <ol>
              {timeline(p).map((e, i) => (
                <li key={i}>
                  <small>{date(e.date)}</small>
                  <h4>{e.title}</h4>
                  <p>{e.note}</p>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </dialog>
  );
}
export function Portfolio({ change, create, load }) {
  const [list, set] = useState<Project[]>([]),
    [ready, start] = useState(false),
    [error, fail] = useState("");
  const [q, search] = useState(""),
    [filter, limit] = useState(""),
    [sort, order] = useState("Title"),
    [id, select] = useState("");
  async function read() {
    set(await api("portfolio"));
    start(true);
  }
  useEffect(() => {
    read().catch((e) => fail(e.message));
  }, []);
  const stages = Array.from(new Set(list.map(stage))).sort();
  const selected = list.find((p) => p.id === id);
  const visible = list.filter(
    (p) =>
      (!filter || stage(p) === filter) &&
      q
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((word) =>
          [
            p.title,
            p.wbs,
            p.description,
            p.fund,
            p.managers?.[0]?.name,
            stage(p),
          ]
            .join(" ")
            .toLowerCase()
            .includes(word),
        ),
  );
  if (sort === "Budget")
    visible.sort((a, b) => Number(b.budget ?? -1) - Number(a.budget ?? -1));
  if (sort === "WBS")
    visible.sort((a, b) =>
      (a.wbs || "").localeCompare(b.wbs || "", undefined, { numeric: true }),
    );
  if (sort === "Open comments")
    visible.sort((a, b) => b.outstanding - a.outstanding);
  return (
    <main className="portfolio">
      <section>
        <div className="row">
          <div>
            <h1>Projects</h1>
            <p>Capital improvement program</p>
          </div>
          <span />
          {create && (
            <button className="primary" onClick={create}>
              <Plus size={17} />
              New project
            </button>
          )}
        </div>
        {ready && (
          <div className="rollup">
            <div>
              <small>Projects shown</small>
              <b>
                {visible.length} <small>of {list.length}</small>
              </b>
            </div>
            {visible.some((p) => p.budget != null) && (
              <div>
                <small>Recorded budget · USD</small>
                <b>
                  {dollars(
                    visible
                      .reduce((v, p) => v + Number(p.budget || 0), 0)
                      .toFixed(2),
                  )}
                </b>
              </div>
            )}
            <div>
              <small>Open comments</small>
              <b>{visible.reduce((n, p) => n + p.outstanding, 0)}</b>
            </div>
            <div>
              <small>Project stages</small>
              <b>{new Set(visible.map(stage)).size}</b>
            </div>
          </div>
        )}
        <div className="projectList">
          <div className="row">
            <div className="find">
              <Search size={17} />
              <input
                type="search"
                aria-label="Search projects"
                placeholder="Search title, description, WBS, fund or manager"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <select
              aria-label="Project stage"
              value={filter}
              onChange={(e) => limit(e.target.value)}
            >
              <option value="">All stages</option>
              {stages.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              aria-label="Sort projects"
              value={sort}
              onChange={(e) => order(e.target.value)}
            >
              {["Title", "WBS", "Budget", "Open comments"].map((k) => (
                <option key={k} value={k}>
                  Sort by {k.toLowerCase()}
                </option>
              ))}
            </select>
          </div>
          <div className="projectScroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Project / WBS",
                    "Fund / Budget",
                    "Project manager",
                    "Stage",
                    "Open",
                    "Latest milestone",
                    "",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => {
                  const event = timeline(p)[0];
                  return (
                    <tr key={p.id} onClick={() => change(p.id)}>
                      <td>
                        <div>
                          <Building2 size={19} />
                          <div>
                            <button
                              className="projectTitle"
                              onClick={(e) => {
                                e.stopPropagation();
                                change(p.id);
                              }}
                            >
                              {p.title}
                            </button>
                            <small>
                              {[p.wbs, p.description]
                                .filter(Boolean)
                                .join(" · ") || "No description"}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        {p.fund || "—"}
                        <small>{dollars(p.budget)}</small>
                      </td>
                      <td>{p.managers?.[0]?.name || "—"}</td>
                      <td>
                        <small className="badge verify">{stage(p)}</small>
                      </td>
                      <td>{p.outstanding}</td>
                      <td>
                        {event?.title || "—"}
                        <small>{event && date(event.date)}</small>
                      </td>
                      <td>
                        <button
                          title="Details and timeline"
                          aria-label={"Details for " + p.title}
                          onClick={(e) => {
                            e.stopPropagation();
                            select(p.id);
                          }}
                        >
                          <History size={16} />
                          Details
                        </button>
                        <ChevronRight size={16} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!visible.length && (
            <div className="empty">
              {error ||
                (!ready
                  ? "Loading projects…"
                  : "No projects match your filters.")}
            </div>
          )}
        </div>
        {selected && (
          <Details
            p={selected}
            close={() => select("")}
            reload={async () => {
              await Promise.all([read(), load()]);
            }}
            open={() => change(selected.id)}
          />
        )}
      </section>
    </main>
  );
}
