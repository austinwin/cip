import React, {
  useState as state,
  useEffect as effect,
  useRef,
  lazy,
  Suspense,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  ChevronRight,
  Plus,
  Minus,
  PanelLeft,
  PanelRight,
  Search,
  Pin,
  Hand,
  Square,
  MoveUpRight,
  TextSelect,
  RotateCw,
  Maximize,
  Undo2,
  Columns2,
  FileText,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Link2,
  Table2,
  ArrowLeft,
  ArrowRight,
  Upload,
  Settings,
  Map,
  Box,
  Play,
  Pause,
  Eye,
  EyeOff,
  Copy,
  RefreshCw,
  CheckCircle2,
  Pencil,
  X,
  Scan,
  LogOut,
  FolderOpen,
  Sheet,
  History,
} from "lucide-react";
import {
  type Anchor,
  type Workspace,
  type View,
  type Page,
  type Issue,
  api,
  label,
  badge,
  uid,
} from "./types";
import Paper from "./Paper";
import "./style.css";
const Spatial = lazy(() => import("./Spatial"));
const Exchange = lazy(() => import("./Exchange"));
const logo = (
  <b className="brand">
    <i>
      <Layers size={21} />
    </i>
    ReviewDesk
  </b>
);
const timestamp = (s: string) =>
  new Date(s).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
function Icon({
  icon: I,
  title,
  click,
  active = false,
  disabled = false,
}: any) {
  return (
    <button
      type="button"
      className={active ? "icon on" : "icon"}
      disabled={disabled}
      title={title}
      aria-label={title}
      onClick={click}
    >
      <I size={17} />
    </button>
  );
}
function Dialog({ name, close, children }: any) {
  return (
    <div className="scrim">
      <section className="modal">
        <div className="row">
          <h2>{name}</h2>
          <span />
          <Icon title="Close" icon={X} click={close} />
        </div>
        {children}
      </section>
    </div>
  );
}
function Form({ children, submit, className = "stack" }: any) {
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        submit(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      {children}
    </form>
  );
}
function App() {
  const [me, user] = state<any>(),
    [conf, config] = state<any>({}),
    [err, error] = state(""),
    [pid, project] = state(
      location.pathname.split("/")[2] || localStorage.getItem("project") || "",
    ),
    [dialog, show] = state("");
  const load = async () => {
    const m = await api("me");
    user(m);
    if (!pid && m.projects.length) project(m.projects[0].id);
  };
  effect(() => {
    api("config").then(config);
    load().catch(() => user(null));
  }, []);
  function change(id) {
    localStorage.setItem("project", id);
    location.assign("/");
  }
  function signout() {
    api("logout", {}).then(() => {
      sessionStorage.clear();
      location.assign("/");
    });
  }
  async function create(d) {
    try {
      const r = await api("command", { ...d, request_id: uid() });
      change(r.project_id);
    } catch (e: any) {
      error(e.message);
    }
  }
  const warning = err && (
    <button className="warning" onClick={() => error("")}>
      {err} ×
    </button>
  );
  if (me === undefined) return null;
  if (!me)
    return (
      <main className="welcome">
        <section>
          {logo}
          <h1>Sign in to review</h1>
          <p>Open your project workspace.</p>
          <Form
            submit={(d) =>
              api("login", d)
                .then(load)
                .catch((e) => error(e.message))
            }
          >
            <label>
              Username
              <input
                required
                name="name"
                autoComplete="username"
                defaultValue={conf.dev ? "pm" : ""}
              />
            </label>
            <label>
              Password
              <input
                name="password"
                required
                type="password"
                autoComplete="current-password"
                defaultValue={conf.dev ? "local-review" : ""}
              />
            </label>
            <button className="primary">
              Sign in <ArrowRight size={16} />
            </button>
            {conf.oidc && <a href="/oidc">Sign in with your organization</a>}
          </Form>
          {warning}
        </section>
      </main>
    );
  const current = me.projects.find((x) => x.id === pid);
  const projects = (
    <select
      aria-label="Project"
      value={current?.id || ""}
      onChange={(e) => change(e.target.value)}
    >
      <option value="" disabled>
        Choose project
      </option>
      {me.projects.map((x) => (
        <option key={x.id} value={x.id}>
          {x.title}
        </option>
      ))}
    </select>
  );
  const head = (
    <>
      {logo}
      <b className="divider" />
      {projects}
      {me.manager && (
        <Icon title="New project" icon={Plus} click={() => show("project")} />
      )}
    </>
  );
  const account = (
    <>
      <button className="profile" onClick={() => show("account")}>
        <i>{me.display_name.charAt(0)}</i>
        {me.display_name}
      </button>
      <Icon title="Sign out" icon={LogOut} click={signout} />
    </>
  );
  const setup = me.manager ? (
    <>
      <Form submit={(d) => create({ action: "project", ...d })}>
        <label>
          Project name
          <input name="title" required placeholder="e.g. North Basin Station" />
        </label>
        <label>
          First stage
          <input name="stage" required defaultValue="90%" />
        </label>
        <button className="primary">Create project</button>
      </Form>
      <hr />
      <button className="outline" onClick={() => create({ action: "demo" })}>
        <Layers size={16} /> Load synthetic review
      </button>
      <p>30 drawings, 679 manual pages and a report.</p>
      {warning}
    </>
  ) : (
    <p>Ask a project manager for access.</p>
  );
  return (
    <>
      {current ? (
        <Desk key={pid} {...{ me, head, account, pid, conf }} />
      ) : (
        <>
          <header>
            {head}
            <span />
            {account}
          </header>
          <main className="welcome">
            <section>
              <h1>{pid ? "Project unavailable" : "Start a review"}</h1>
              {setup}
            </section>
          </main>
        </>
      )}
      {dialog && (
        <Dialog
          name={dialog === "account" ? "Account" : "New project"}
          close={() => show("")}
        >
          {dialog === "account" ? (
            <>
              {me.display_name}
              {me.issuer === "local" && (
                <Form
                  submit={(d) =>
                    api("password", d)
                      .then(() => show(""))
                      .catch((e) => error(e.message))
                  }
                >
                  <label>
                    New password
                    <input
                      required
                      minLength={14}
                      type="password"
                      name="password"
                    />
                  </label>
                  <button className="primary">Change password</button>
                </Form>
              )}
              {warning}
            </>
          ) : (
            setup
          )}
        </Dialog>
      )}
    </>
  );
}
const fresh = (s: string, page?: Page): View => ({
  submission_id: s,
  page_id: page?.id,
  file_id: page?.file_id,
  zoom: 1,
  rotation: 0,
});
function Desk({ pid, me, head, account, conf }) {
  const root = "p/" + pid,
    base = "/api/" + root,
    store = "draft-" + pid + me.id;
  const [w, set] = state<Workspace>(),
    [error, fail] = state(""),
    [status, say] = state("Saved"),
    [views, put] = state<View[]>([]),
    [side, activate] = state(0),
    [split, divide] = state(false),
    [ratio, resize] = state(50);
  const [tool, use] = state("pan"),
    [left, tree] = state(true),
    [right, thread] = state(true),
    [register, table] = state(true),
    [hidden, hide] = state(false),
    [dialog, show] = state(""),
    [open, expand] = state(""),
    [filter, queue] = state("all");
  const [item, select] = state(""),
    [aid, highlight] = state(""),
    [query, search] = state(""),
    [hits, results] = state<any[]>([]),
    [prior, match] = state(""),
    [reply, write] = state(""),
    [action, choose] = state("reply");
  const [draft, edit] = state<any>(() =>
    JSON.parse(sessionStorage.getItem(store) || "null"),
  );
  const [saving, busy] = state(false);
  const backward = useRef<View[][]>([[], []]),
    forward = useRef<View[][]>([[], []]),
    input = useRef<HTMLInputElement>(null);
  const retry = useRef({ body: "", id: "" });
  const read = async () => {
    const data: Workspace = await api(root);
    set(data);
    return data;
  };
  const bad = (e: any) => {
    fail(e.message);
    say("Not saved");
  };
  effect(() => {
    read()
      .then((data) => {
        const i = location.pathname.split("/")[4],
          a = new URLSearchParams(location.search).get("anchor");
        const issue =
          data.issues.find((x) => x.id === i) ||
          (i ? undefined : data.issues[0]);
        const anchors = data.anchors.filter((x) => x.issue_id === issue?.id);
        const anchor = a
          ? anchors.find((x) => x.id === a)
          : anchors.find((x) => x.purpose === "origin") || anchors[0];
        if (i && (!issue || (a && !anchor)))
          fail(
            "This issue or location is unavailable. Check your project access.",
          );
        const s = data.submissions.at(-1)?.id || "";
        const first = data.files.find(
          (f) => f.submission_id === s && f.processing === "ready",
        );
        const pg = data.pages.find((x) => x.file_id === first?.id);
        const v =
          i && !anchor ? fresh(s) : anchor ? from(anchor, !!i) : fresh(s, pg);
        put([v, v]);
        select(issue?.id || "");
        highlight(anchor?.id || "");
        expand(v.file_id || "");
      })
      .catch(bad);
  }, []);
  const pending = w?.files.some((x) =>
    ["indexing", "quarantine"].includes(x.processing),
  );
  effect(() => {
    if (pending) {
      const t = setInterval(() => read().catch(bad), 1700);
      return () => clearInterval(t);
    }
  }, [pending]);
  effect(() => {
    if (draft) sessionStorage.setItem(store, JSON.stringify(draft));
    else sessionStorage.removeItem(store);
  }, [draft]);
  effect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (reply || draft) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [reply, draft]);
  const clock = w?.sessions.find((x) => x.user_id === me.id && !x.ended_at);
  effect(() => {
    if (!clock) return;
    let last = Date.now();
    const active = () => {
      last = Date.now();
    };
    const timer = setInterval(() => {
      const pause = Date.now() - last > 120000 || document.hidden;
      api("command", {
        action: pause ? "pause" : "beat",
        project_id: pid,
        submission_id: clock.submission_id,
        request_id: uid(),
      })
        .then(async () => {
          if (pause) await read();
        })
        .catch(bad);
    }, 30000);
    window.addEventListener("pointermove", active);
    window.addEventListener("keydown", active);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pointermove", active);
      window.removeEventListener("keydown", active);
    };
  }, [clock?.id]);
  function from(a: Anchor, focus = true): View {
    return {
      ...fresh(a.submission_id),
      file_id: a.file_id,
      page_id: a.page_id,
      kind: a.kind,
      zoom: focus ? 1.65 : 1,
      rotation: a.geometry.rotation || 0,
      focus: a,
    };
  }
  const view = views[side],
    sid = view?.submission_id;
  const sub = w?.submissions.find((x) => x.id === sid),
    files = w?.files.filter((x) => x.submission_id === sid) || [];
  const page = w?.pages.find((x) => x.id === view?.page_id);
  const internal = ["pm", "reviewer"].includes(w?.role || ""),
    pm = w?.role === "pm",
    external = w?.role === "eor";
  const current = w?.issues.find((x) => x.id === item),
    anchors = w?.anchors.filter((x) => x.issue_id === item) || [];
  function go(v: View, n = side, push = true) {
    if (push) {
      backward.current[n].push(views[n]);
      forward.current[n] = [];
    }
    put((old) => old.map((x, j) => (j === n ? v : x)));
    activate(n);
    if (n === 1) divide(true);
    expand(v.file_id || "");
  }
  function history(back: boolean) {
    const [a, b] = back ? [backward, forward] : [forward, backward],
      v = a.current[side].pop();
    if (v) {
      b.current[side].push(view);
      go(v, side, false);
    }
  }
  function turn(delta: number) {
    const pg = w?.pages.find(
      (x) =>
        x.file_id === page?.file_id &&
        x.page_no === (page?.page_no || 0) + delta,
    );
    if (pg) go(fresh(sid, pg));
  }
  function undo() {
    if (draft) edit({ ...draft, anchors: draft.anchors.slice(0, -1) });
  }
  effect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        show("");
        use("pan");
        match("");
        return;
      }
      if (
        dialog ||
        !w ||
        !view ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement).tagName,
        )
      )
        return;
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        undo();
      } else if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key === "f")) {
        e.preventDefault();
        tree(true);
        setTimeout(() => input.current?.focus(), 10);
      } else if (e.key.toLowerCase() === "p" && internal) use("point");
      else if (e.key === "ArrowRight") turn(1);
      else if (e.key === "ArrowLeft") turn(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  effect(() => {
    let valid = true;
    const timer = setTimeout(() => {
      if (query)
        api(root + "/search?q=" + encodeURIComponent(query))
          .then((x) => valid && results(x))
          .catch(bad);
      else results([]);
    }, 220);
    return () => {
      valid = false;
      clearTimeout(timer);
    };
  }, [query, pending]);
  if (!w || !view)
    return (
      <main className="welcome">
        {error ? (
          <section>
            {error}
            <a href="/"> Return home</a>
          </section>
        ) : (
          "Opening workspace…"
        )}
      </main>
    );
  const data = w;
  function filePages(id?: string) {
    return data.pages.filter((x) => x.file_id === id);
  }
  function openFile(f, n = side) {
    if (f.id === open) {
      expand("");
      return;
    }
    if (f.processing === "ready")
      go(
        {
          ...fresh(f.submission_id, filePages(f.id)[0]),
          file_id: f.id,
          kind: f.kind,
        },
        n,
      );
    expand(open === f.id ? "" : f.id);
  }
  const sName = (s) => (s ? s.stage + " · Rev " + s.revision : "No submission");
  const findSub = (id) => data.submissions.find((x) => x.id === id);
  const userName = (id) =>
    data.members.find((x) => x.id === id)?.display_name || "Unassigned";
  async function run(d: any, ok?: (r: any, w: Workspace) => void) {
    if (saving) return;
    busy(true);
    say("Saving…");
    fail("");
    try {
      const body = JSON.stringify(d);
      if (retry.current.body !== body) retry.current = { body, id: uid() };
      const r = await api("command", {
        project_id: pid,
        ...d,
        request_id: retry.current.id,
      });
      const updated = await read();
      retry.current.body = "";
      say("Saved");
      show("");
      ok?.(r, updated);
    } catch (e: any) {
      bad(e);
    } finally {
      busy(false);
    }
  }
  function pick(i: string, a?: Anchor, n = side, move = true) {
    if (reply && i !== item) {
      fail("Save or clear your response before switching issues.");
      return;
    }
    const target =
      a ||
      data.anchors.find((x) => x.issue_id === i && x.purpose === "origin") ||
      data.anchors.find((x) => x.issue_id === i);
    select(i);
    thread(true);
    highlight(target?.id || "");
    match("");
    choose("reply");
    if (target && move) go(from(target), n);
  }
  function begin(target?: Issue) {
    edit({
      issue_id: target?.id,
      version: target?.version,
      submission_id: sid,
      anchors: [],
      body: "",
      assigned_to: "",
      area: "",
    });
    thread(true);
  }
  function mark(a: Anchor) {
    if (!internal) return;
    if (prior && a.submission_id !== latest.id) {
      fail("Pin the newer submission to confirm the match.");
      return;
    }
    const buf = draft || {
      submission_id: sid,
      anchors: [],
      body: "",
      assigned_to: "",
      area: "",
    };
    edit({
      ...buf,
      anchors: [...buf.anchors, { ...a, prior_id: prior || undefined }],
    });
    thread(true);
    use("pan");
    match("");
  }
  const latest = data.submissions.at(-1);
  const unmatched = (i: Issue) =>
    data.anchors.some(
      (a) =>
        a.issue_id === i.id &&
        !a.prior_id &&
        a.kind === "pdf" &&
        a.submission_id !== latest?.id &&
        !data.files.some(
          (f) => f.submission_id === latest?.id && f.id === a.file_id,
        ) &&
        !data.anchors.some(
          (b) => b.prior_id === a.id && b.submission_id === latest?.id,
        ),
    );
  function compare(a: Anchor) {
    if (draft) {
      fail("Save or discard the current draft before beginning a comparison.");
      return;
    }
    const old = data.files.find(
      (f) => f.id === a.file_id && f.submission_id === a.submission_id,
    );
    const file = data.files.find(
      (f) => f.slot === old?.slot && f.submission_id === latest.id,
    );
    const orig = data.pages.find((pg) => pg.id === a.page_id);
    const candidates = filePages(file?.id).filter(
      (pg) => label(pg) === label(orig),
    );
    go(from(a, false), 0);
    go(
      fresh(latest.id, candidates.length === 1 ? candidates[0] : undefined),
      1,
    );
    if (!file || candidates.length !== 1)
      fail("No unique sheet match. Select the revised page manually.");
    begin(current);
    match(a.id!);
    use("point");
  }
  function copy(a?: Anchor) {
    navigator.clipboard
      .writeText(
        location.origin +
          "/projects/" +
          pid +
          "/issues/" +
          item +
          (a ? "?anchor=" + a.id : ""),
      )
      .then(() => say("Link copied"))
      .catch(bad);
  }
  function pane(v: View, n: number) {
    const pg = data.pages.find((x) => x.id === v.page_id),
      f = data.files.find(
        (x) => x.id === v.file_id && x.submission_id === v.submission_id,
      );
    const marks = [...data.anchors, ...(draft?.anchors || [])]
      .filter(
        (x) =>
          x.submission_id === v.submission_id &&
          x.page_id === v.page_id &&
          x.file_id === v.file_id,
      )
      .map((a) => ({
        ...a,
        number:
          data.issues.find((i) => i.id === (a.issue_id || draft?.issue_id))
            ?.number ||
          (!a.id ? (data.issues.at(-1)?.number || 0) + 1 : undefined),
      }))
      .sort((a, b) => Number(a.id === aid) - Number(b.id === aid));
    return (
      <div
        key={n}
        className={"pane " + (n === side ? "focused" : "")}
        style={{ flex: split ? (n === 0 ? ratio : 100 - ratio) : 1 }}
        onPointerDownCapture={() => activate(n)}
      >
        <div className="tab">
          <FileText size={15} />
          <strong>
            {pg
              ? label(pg) + "  /  " + f?.slot
              : v.kind === "map"
                ? "Site map"
                : f?.slot || "Select a file"}
          </strong>
          <span />
          {sName(findSub(v.submission_id))}
        </div>
        {v.kind === "map" || v.kind === "model" || v.kind === "glb" ? (
          <Suspense fallback="Opening…">
            <Spatial
              {...{
                base,
                view: v,
                data,
                pm,
                run,
                bad,
                marks,
                mark,
                internal,
                pick: (a) => pick(a.issue_id, a, n),
              }}
            />
          </Suspense>
        ) : pg && f?.processing === "ready" ? (
          <Paper
            key={pg.file_id}
            base={base}
            side={n}
            page={pg}
            view={v}
            marks={hidden ? [] : marks}
            active={aid}
            tool={tool}
            onPick={(a) => pick(a.issue_id!, a, n, false)}
            onMark={mark}
            pan={(center) => go({ ...v, center }, n, false)}
          />
        ) : (
          <div className="empty">
            <FolderOpen size={34} />
            <h3>{pending ? "Indexing documents…" : "Choose a document"}</h3>
            <p>
              {pending
                ? "Progress appears in the file list."
                : "Select a file in the left panel to start reviewing."}
            </p>
            {pm && (
              <button className="primary" onClick={() => show("Documents")}>
                Manage files
              </button>
            )}
          </div>
        )}
        {pg && (
          <div className="foot">
            <Icon
              title="Previous page"
              icon={ChevronLeft}
              click={() => turn(-1)}
            />
            Page {pg.page_no} of {f?.pages}
            <Icon title="Next page" icon={ChevronRight} click={() => turn(1)} />
            {pg.ocr && "OCR"}
            <span />
            {internal && (
              <button
                onClick={() =>
                  run({
                    action: "complete",
                    submission_id: v.submission_id,
                    page_id: pg.id,
                    file_id: pg.file_id,
                    enabled: !complete(pg, v.submission_id),
                  })
                }
              >
                <CheckCircle2
                  size={15}
                  color={
                    complete(pg, v.submission_id) ? "green" : "currentColor"
                  }
                />
                {complete(pg, v.submission_id) ? "Reviewed" : "Mark reviewed"}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }
  function complete(pg, s = sid) {
    return data.completed.some(
      (x) => x.page_id === pg.id && x.submission_id === s,
    );
  }
  const draftForm = draft && (
    <div className="stack">
      <h3>
        {draft.issue_id
          ? "Add to #" +
            data.issues.find((x) => x.id === draft.issue_id)?.number
          : "New issue"}
      </h3>
      {prior && (
        <p className="hint">
          Check the sheet match and pin the revised position in the right pane.
        </p>
      )}
      <small>{draft.anchors.length} unsaved locations · P to pin</small>
      {draft.anchors.map((a, j) => (
        <button key={j} onClick={() => go(from(a))}>
          {a.label} · {a.geometry.shape || a.kind}
        </button>
      ))}
      {!draft.issue_id && (
        <>
          <textarea
            placeholder="Describe the issue"
            value={draft.body}
            onChange={(e) => edit({ ...draft, body: e.target.value })}
          />
          <input
            placeholder="Discipline"
            value={draft.area}
            onChange={(e) => edit({ ...draft, area: e.target.value })}
          />
          <select
            value={draft.assigned_to}
            onChange={(e) => edit({ ...draft, assigned_to: e.target.value })}
          >
            <option value="">Assign to…</option>
            {data.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </select>
        </>
      )}
      <div className="row">
        <button
          onClick={() => {
            edit(null);
            match("");
            use("pan");
          }}
        >
          Discard
        </button>
        <span />
        {(draft.issue_id ? ["locate"] : ["draft", "create"]).map((a) => (
          <button
            key={a}
            className={a === "draft" ? "outline" : "primary"}
            disabled={saving || !!prior}
            onClick={() =>
              run({ ...draft, action: a }, (r, d) => {
                edit(null);
                select(r.issue_id);
                highlight(
                  d.anchors.findLast((x) => x.issue_id === r.issue_id)?.id ||
                    "",
                );
                use("pan");
              })
            }
          >
            {a === "draft"
              ? "Draft"
              : a === "create"
                ? "Issue"
                : "Confirm locations"}
          </button>
        ))}
      </div>
    </div>
  );
  const actions = [
    "reply",
    ...(internal ? ["note", "assign"] : []),
    ...(current?.status === "issued" && (pm || external) ? ["respond"] : []),
    ...(pm && current?.status === "resolution" ? ["resolve"] : []),
    ...(pm && current?.status === "verify" ? ["verify"] : []),
    ...(internal && current?.status === "closed" ? ["reopen"] : []),
    ...(pm && current?.status === "closed" ? ["mylar"] : []),
    ...(internal && current?.status === "draft" ? ["edit", "issue"] : []),
    ...(internal && current?.status === "reopened" ? ["issue"] : []),
    ...(pm && current && !["closed", "withdrawn"].includes(current.status)
      ? ["withdraw"]
      : []),
  ];
  const composer = current && (internal || external) && (
    <Form
      className="composer stack"
      submit={(d) =>
        run(
          {
            action,
            issue_id: item,
            version: current.version,
            ...d,
            note: reply,
            body: reply,
          },
          () => {
            write("");
            choose("reply");
          },
        )
      }
    >
      <select
        aria-label="Thread action"
        value={action}
        onChange={(e) => choose(e.target.value)}
      >
        {actions.map((a) => (
          <option key={a} value={a}>
            {{
              reply: "Reply",
              note: "Private note",
              assign: "Assign issue",
              verify: "Verify change",
              resolve: "Resolve disagreement",
              mylar: "Record Mylar action",
              respond: "Consultant response",
              edit: "Edit draft",
              issue: "Issue now",
            }[a] || a}
          </option>
        ))}
      </select>
      {action === "assign" && (
        <select name="assigned_to">
          {data.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.display_name}
            </option>
          ))}
        </select>
      )}
      {["respond", "resolve"].includes(action) && (
        <>
          <select name="code">
            <option value="A">A · Accept</option>
            {action === "respond" && <option value="C">C · Clarify</option>}
            <option value="D">D · Disagree</option>
          </select>
          {action === "respond" ? (
            <input required name="revision" placeholder="Intended revision" />
          ) : (
            <input required type="date" name="date" />
          )}
        </>
      )}
      {action === "verify" && (
        <>
          <select required name="evidence_id">
            <option value="">Select revised evidence</option>
            {anchors
              .filter((a) => a.purpose === "revision")
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} · {sName(findSub(a.submission_id))}
                </option>
              ))}
          </select>
          <input
            name="exception"
            placeholder="Explain any unverified references"
          />
        </>
      )}
      {action !== "assign" && (
        <textarea
          placeholder={
            action === "reply"
              ? "Write a reply…"
              : action === "note"
                ? "Internal only…"
                : "Text or reason…"
          }
          value={reply}
          onChange={(e) => write(e.target.value)}
        />
      )}
      <button disabled={saving} className="primary">
        Save {action}
      </button>
    </Form>
  );
  const threadView = current ? (
    <>
      <div className="scroll detail">
        <div className="row">
          <h2>#{current.number}</h2>
          <small className={"badge " + current.status}>
            {badge[current.status]}
          </small>
          <span />
          <Icon
            title="Copy issue link"
            icon={Link2}
            click={() => copy(anchors.find((a) => a.id === aid))}
          />
        </div>
        <h3>{current.functional_area || "Review comment"}</h3>
        <p className="body">{current.body}</p>
        <small>Assigned to</small>
        <div className="person">
          <i>{userName(current.assigned_to)[0]}</i>
          {userName(current.assigned_to)}
        </div>
        <hr />
        <div className="row">
          <strong>Locations · {anchors.length}</strong>
          <span />
          {internal && (
            <button className="blue" onClick={() => begin(current)}>
              <Plus size={15} /> Add
            </button>
          )}
        </div>
        {anchors.map((a) => (
          <div
            key={a.id}
            className={"location row " + (aid === a.id ? "sel" : "")}
          >
            <button onClick={() => pick(item, a)}>
              <Pin size={14} />
              {a.label}
              <small>
                {data.pages.find((pg) => pg.id === a.page_id)?.page_no
                  ? "p. " +
                    data.pages.find((pg) => pg.id === a.page_id)?.page_no
                  : ""}
                {a.prior_id ? " · Revised" : ""}
              </small>
            </button>
            <span />
            {internal && a.page_id && latest?.id !== a.submission_id && (
              <Icon
                title="Compare revised sheet"
                icon={History}
                click={() => compare(a)}
              />
            )}
            <Icon
              title="Open in second pane"
              icon={Columns2}
              click={() => pick(item, a, 1)}
            />
            <Icon title="Copy location" icon={Copy} click={() => copy(a)} />
          </div>
        ))}
        <hr />
        <strong>Activity</strong>
        {data.events
          .filter((e) => e.issue_id === item)
          .map((e) => (
            <div className="event" key={e.id}>
              <b>{e.display_name}</b> · {e.changes.role.toUpperCase()}
              <small>
                {timestamp(e.recorded_at)} · {e.action}{" "}
                {e.action_code || e.resolve_code}{" "}
                {e.visibility === "internal" ? " · Private" : ""}
              </small>
              {e.note && <p>{e.note}</p>}
              <details>
                <summary>
                  {e.changes.previous && badge[e.changes.previous] + " → "}
                  {badge[e.changes.status]}
                </summary>
                {Object.entries(e.changes)
                  .filter(
                    ([k, v]) =>
                      v && !["added", "status", "previous", "role"].includes(k),
                  )
                  .map(([k, v]) => (
                    <p key={k}>
                      {k.replaceAll("_", " ")} · {String(v)}
                    </p>
                  ))}
                {e.evidence_id && (
                  <button
                    onClick={() =>
                      pick(
                        item,
                        anchors.find((a) => a.id === e.evidence_id),
                      )
                    }
                  >
                    View evidence
                  </button>
                )}
              </details>
            </div>
          ))}
      </div>
      {composer}
    </>
  ) : (
    <div className="empty">Select an issue or press P to pin.</div>
  );
  const showIssues = data.issues.filter(
    (i) =>
      filter === "all" ||
      i.status === filter ||
      (filter === "unmatched" && unmatched(i)),
  );
  const demo = data.history.some((h) => h.action === "demo");
  const canSeed =
    demo &&
    !data.issues.length &&
    !pending &&
    data.files.every((f) => f.processing === "ready");
  async function send(d) {
    const form = new FormData();
    form.append("submission_id", sid);
    form.append("slot", d.slot);
    form.append("file", d.file);
    form.append("request_id", uid());
    say("Uploading…");
    busy(true);
    try {
      await api(root + "/upload", form);
      await read();
      say("Uploaded");
      show("");
    } catch (e) {
      bad(e);
    } finally {
      busy(false);
    }
  }
  return (
    <>
      <header>
        {head}
        <span />
        <button className="stage" onClick={() => show("Documents")}>
          {sName(sub)} <ChevronDown size={14} />
        </button>
        {internal && (
          <Icon
            title={clock ? "Pause review" : "Start review"}
            icon={clock ? Pause : Play}
            active={!!clock}
            click={() =>
              run({
                action: clock ? "pause" : "start",
                submission_id: clock?.submission_id || sid,
              })
            }
          />
        )}
        <Icon
          title="Project summary"
          icon={Table2}
          click={() => show("Project summary")}
        />
        {pm && (
          <>
            <Icon
              title="Excel exchange"
              icon={Sheet}
              click={() => show("Excel exchange")}
            />
            <Icon
              title="Project team"
              icon={Settings}
              click={() => show("Project team")}
            />
          </>
        )}
        <b className="divider" />
        {account}
      </header>
      <div className="toolbar row">
        <Icon
          title="Toggle files"
          active={left}
          icon={PanelLeft}
          click={() => tree(!left)}
        />
        <Icon icon={ArrowLeft} title="Back" click={() => history(true)} />
        <Icon icon={ArrowRight} title="Forward" click={() => history(false)} />
        <b className="divider" />
        {[
          ["pan", "Pan", Hand],
          ["text", "Select text", TextSelect],
          ["point", "Pin (P)", Pin],
          ["box", "Rectangle", Square],
          ["arrow", "Arrow", MoveUpRight],
        ].map(([key, title, I]: any, j) => (
          <Icon
            key={key}
            disabled={j > 1 && !internal}
            title={title}
            icon={I}
            active={tool === key}
            click={() => use(key)}
          />
        ))}
        <Icon
          title="Undo markup"
          icon={Undo2}
          disabled={!draft?.anchors.length}
          click={undo}
        />
        <Icon
          title="Toggle annotations"
          icon={hidden ? EyeOff : Eye}
          click={() => hide(!hidden)}
        />
        <b className="divider" />
        <Icon
          title="Zoom out"
          icon={Minus}
          click={() => go({ ...view, zoom: Math.max(0.5, view.zoom / 1.25) })}
        />
        <button
          title="Fit page"
          aria-label="Fit page"
          onClick={() => go({ ...view, zoom: 1, center: undefined })}
        >
          {Math.round(view.zoom * 100)}%
        </button>
        <Icon
          title="Zoom in"
          icon={Plus}
          click={() => go({ ...view, zoom: Math.min(10, view.zoom * 1.25) })}
        />
        <Icon
          title="Rotate"
          icon={RotateCw}
          click={() => go({ ...view, rotation: (view.rotation + 90) % 360 })}
        />
        <Icon
          title="Split view"
          icon={Columns2}
          active={split}
          click={() => {
            divide(!split);
            activate(0);
          }}
        />
        <Icon
          title="Full screen"
          icon={Maximize}
          click={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : document.documentElement.requestFullscreen()
          }
        />
        <span />
        <small className="saved">
          {status === "Saved" && <Check size={14} />} {status}
        </small>
        <Icon
          title="Refresh"
          icon={RefreshCw}
          click={() =>
            read()
              .then(() => {
                fail("");
                say("Refreshed");
              })
              .catch(bad)
          }
        />
        {internal && (
          <button
            className="primary"
            disabled={!!draft}
            onClick={() => {
              begin();
              use("point");
            }}
          >
            <Plus size={16} />
            New issue
          </button>
        )}
        <Icon
          title="Toggle thread"
          icon={PanelRight}
          active={right}
          click={() => thread(!right)}
        />
      </div>
      <div className="work">
        {left && (
          <aside className="files">
            <div className="row">
              <strong>Documents</strong>
              <span />
              {pm && (
                <Icon
                  title="Upload"
                  icon={Upload}
                  click={() => show("Documents")}
                />
              )}
            </div>
            <select
              aria-label="Submission"
              value={sid}
              onChange={(e) => {
                go(fresh(e.target.value));
                search("");
              }}
            >
              {data.submissions.map((s) => (
                <option key={s.id} value={s.id}>
                  {sName(s)}
                </option>
              ))}
            </select>
            <div className="find">
              <Search size={15} />
              <input
                ref={input}
                placeholder="Find sheet or text   /"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {query && (
                <Icon title="Clear" icon={X} click={() => search("")} />
              )}
            </div>
            <div className="scroll">
              {pending && <p className="hint">Indexing · Search incomplete</p>}
              {canSeed && (
                <button
                  className="primary"
                  onClick={() =>
                    run(
                      {
                        action: "sampleIssues",
                        submission_id: data.submissions[0].id,
                      },
                      () => location.reload(),
                    )
                  }
                >
                  Load issues 18 & 19
                </button>
              )}
              {query
                ? hits.map((h) => {
                    const pg = data.pages.find((x) => x.id === h.id),
                      f =
                        files.find((x) => x.id === pg?.file_id) ||
                        data.files.find((x) => x.id === pg?.file_id);
                    return (
                      pg &&
                      f && (
                        <button
                          key={h.id}
                          className="hit"
                          onClick={() =>
                            go(
                              fresh(f.submission_id, pg),
                              view.page_id ? 1 : side,
                            )
                          }
                        >
                          {label(pg)} · p. {pg.page_no}
                          <small>{h.excerpt}</small>
                        </button>
                      )
                    );
                  })
                : files.map((f) => (
                    <React.Fragment key={f.id}>
                      <button className="file" onClick={() => openFile(f)}>
                        {open === f.id ? (
                          <ChevronDown size={14} />
                        ) : (
                          <ChevronRight size={14} />
                        )}
                        {f.kind === "pdf" ? (
                          <FileText size={16} />
                        ) : (
                          <Box size={16} />
                        )}
                        {f.slot}
                        <span />
                        <small>{f.pages || ""}</small>
                      </button>
                      {f.processing !== "ready" && (
                        <p>
                          {f.processing} · {filePages(f.id).length}/
                          {f.pages || "?"} {f.error}
                          {pm && f.processing === "failed" && (
                            <button
                              onClick={() =>
                                run({ action: "retry", file_id: f.id })
                              }
                            >
                              Retry
                            </button>
                          )}
                        </p>
                      )}
                      {f.id === open &&
                        f.processing === "ready" &&
                        filePages(f.id).map((pg) => (
                          <div
                            key={pg.id}
                            ref={(el) => {
                              if (
                                el &&
                                pg.id === page?.id &&
                                el.parentElement?.dataset.last !== pg.id
                              ) {
                                el.parentElement!.dataset.last = pg.id;
                                el.scrollIntoView({ block: "center" });
                              }
                            }}
                            className={
                              "page row " + (pg.id === page?.id ? "sel" : "")
                            }
                          >
                            <button
                              onClick={() => go(fresh(sid, pg))}
                              title={f.file_name + " · " + pg.printed_label}
                            >
                              <img
                                loading="lazy"
                                src={base + "/thumb/" + pg.id}
                              />
                              {label(pg)}
                              {complete(pg) && <Check size={12} />}
                            </button>
                            <span />
                            <small>{pg.page_no}</small>
                            {pg.id === page?.id && internal && (
                              <Icon
                                title="Correct index"
                                icon={Pencil}
                                click={() => show("Correct index")}
                              />
                            )}
                          </div>
                        ))}
                    </React.Fragment>
                  ))}
              {!files.length && (
                <button onClick={() => show("Documents")}>
                  Manage documents
                </button>
              )}
            </div>
            <button
              className="outline"
              onClick={() => go({ ...fresh(sid), kind: "map" })}
            >
              <Map size={16} />
              Site map
            </button>
          </aside>
        )}
        <main className="center">
          <div className="panes">
            {pane(views[0], 0)}
            {split && (
              <>
                <div
                  className="handle"
                  onPointerDown={(e) =>
                    e.currentTarget.setPointerCapture(e.pointerId)
                  }
                  onPointerMove={(e) => {
                    if (e.buttons) {
                      const r =
                        e.currentTarget.parentElement!.getBoundingClientRect();
                      resize(
                        Math.max(
                          20,
                          Math.min(80, (100 * (e.clientX - r.left)) / r.width),
                        ),
                      );
                    }
                  }}
                />
                {pane(views[1], 1)}
              </>
            )}
          </div>
          <div className="register">
            <div className="row">
              <button onClick={() => table(!register)}>
                <Table2 size={16} />
                Issue register <small>{showIssues.length}</small>
              </button>
              <span />
              <select
                aria-label="Queue"
                value={filter}
                onChange={(e) => {
                  queue(e.target.value);
                  table(true);
                }}
              >
                <option value="all">All issues</option>
                {Object.entries({ ...badge, unmatched: "Unmatched" }).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ),
                )}
              </select>
              <Icon
                title="Toggle register"
                icon={register ? ChevronDown : ChevronUp}
                click={() => table(!register)}
              />
            </div>
            {register && (
              <div className="grid">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Comment</th>
                      <th>Assigned to</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {showIssues.map((i) => (
                      <tr
                        className={item === i.id ? "sel" : ""}
                        key={i.id}
                        onClick={() => pick(i.id)}
                      >
                        <td>#{i.number}</td>
                        <td>{i.body}</td>
                        <td>{userName(i.assigned_to)}</td>
                        <td>
                          <small className={"badge " + i.status}>
                            {badge[i.status]}
                          </small>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!showIssues.length && <p>No issues in this queue.</p>}
              </div>
            )}
          </div>
        </main>
        {right && (
          <aside className="thread">
            <div className="row">
              <strong>Issue details</strong>
              <span />
              {current && <small>v{current.version}</small>}
            </div>
            {draft ? (
              <div className="scroll detail">{draftForm}</div>
            ) : (
              threadView
            )}
          </aside>
        )}
      </div>
      {dialog && (
        <Dialog name={dialog} close={() => show("")}>
          {dialog === "Correct index" && page && (
            <Form
              submit={(d) =>
                run({
                  ...d,
                  action: "index",
                  page_id: page.id,
                  previous: {
                    sheet_no: page.sheet_no,
                    printed_label: page.printed_label,
                  },
                })
              }
            >
              <label>
                Sheet ID
                <input name="sheet_no" defaultValue={page.sheet_no || ""} />
              </label>
              <label>
                Printed label
                <input
                  required
                  name="printed_label"
                  defaultValue={page.printed_label}
                />
              </label>
              <button className="primary">Update index</button>
            </Form>
          )}
          {dialog === "Documents" && (
            <>
              <h3>
                {sName(sub)} {sub?.sealed_at ? "· Sealed" : ""}
              </h3>
              {files.map((f) => (
                <p key={f.id}>
                  {f.slot} · {f.file_name} · {f.processing}
                </p>
              ))}
              {pm && (
                <>
                  {!sub?.sealed_at ? (
                    <>
                      <Form submit={send}>
                        <input
                          name="slot"
                          required
                          placeholder="Unique slot, e.g. Drawings"
                        />
                        <input
                          type="file"
                          required
                          name="file"
                          accept=".pdf,.glb"
                        />
                        <button className="primary" disabled={saving}>
                          Upload PDF or GLB
                        </button>
                      </Form>
                      <button
                        onClick={() =>
                          run({ action: "seal", submission_id: sid })
                        }
                      >
                        Seal manifest
                      </button>
                    </>
                  ) : (
                    <Form
                      submit={(d) =>
                        run({ ...d, action: "approve", submission_id: sid })
                      }
                    >
                      <textarea
                        required
                        name="note"
                        placeholder="Sign-off reason and outstanding exceptions"
                      />
                      <button className="outline">
                        Approve sealed package
                      </button>
                    </Form>
                  )}
                  <hr />
                  <h3>New submission</h3>
                  <Form
                    submit={(d) =>
                      run(
                        {
                          action: "submission",
                          submission_id: sid,
                          stage: d.stage,
                          revision: Number(d.revision),
                          sample: !!d.sample,
                          carry: files
                            .filter((f) => d[f.id])
                            .map((f) => f.slot),
                        },
                        (r) => go(fresh(r.submission_id)),
                      )
                    }
                  >
                    <div className="row">
                      <label>
                        Stage
                        <input
                          name="stage"
                          defaultValue={sub?.stage}
                          required
                        />
                      </label>
                      <label>
                        Revision
                        <input
                          name="revision"
                          type="number"
                          min={0}
                          defaultValue={sub?.revision + 1}
                          required
                        />
                      </label>
                    </div>
                    {files.map((f) => (
                      <label key={f.id}>
                        <input
                          type="checkbox"
                          name={f.id}
                          defaultChecked={f.slot !== "Drawings"}
                        />{" "}
                        Carry {f.slot}
                      </label>
                    ))}
                    {demo && (
                      <label>
                        <input type="checkbox" name="sample" /> Generate
                        reordered drawings with shifted detail
                      </label>
                    )}
                    <button className="primary">Open submission</button>
                  </Form>
                </>
              )}
            </>
          )}
          {dialog === "Project team" && (
            <>
              {data.members.map((m) => (
                <div key={m.id}>
                  <div className="row">
                    {m.display_name} · {m.role}
                    <span />
                    {m.id !== me.id && (
                      <button
                        onClick={() => run({ action: "remove", member: m.id })}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {m.role === "eor" &&
                    files.map((f) => (
                      <label key={f.id}>
                        <input
                          type="checkbox"
                          checked={f.releases.includes(m.id)}
                          onChange={(e) =>
                            run({
                              action: "release",
                              member: m.id,
                              file_id: f.id,
                              enabled: e.target.checked,
                            })
                          }
                        />{" "}
                        Release {f.file_name}
                      </label>
                    ))}
                </div>
              ))}
              <hr />
              <Form submit={(d) => run({ ...d, action: "member" })}>
                <h3>Add or update member</h3>
                <input
                  name="name"
                  required
                  placeholder="Username or OIDC subject"
                />
                <input
                  name="display_name"
                  placeholder="Display name for new account"
                />
                <input
                  name="password"
                  type="password"
                  placeholder="New account password (14+ characters)"
                />
                {conf.oidc && (
                  <label>
                    <input name="oidc" type="checkbox" /> OIDC account
                  </label>
                )}
                <select name="role">
                  <option value="reviewer">Reviewer</option>
                  <option value="eor">Consultant</option>
                  <option value="pm">Project manager</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button className="primary">Save member</button>
              </Form>
            </>
          )}
          {dialog === "Project summary" && (
            <>
              <h3>
                {data.issues.length} issues ·{" "}
                {
                  data.issues.filter((i) => i.closure_basis === "verified")
                    .length
                }{" "}
                verified
              </h3>
              <p>{data.completed.length} personal sheet reviews</p>
              {data.members
                .filter((m) => pm || m.id === me.id)
                .map((m) => (
                  <p key={m.id}>
                    {m.display_name} ·{" "}
                    {Math.round(
                      (data.sessions
                        .filter((x) => x.user_id === m.id)
                        .reduce((s, x) => s + x.active_seconds, 0) +
                        data.corrections
                          .filter((h) => h.changes.actor === m.id)
                          .reduce((s, h) => s + h.changes.seconds, 0)) /
                        60,
                    )}{" "}
                    minutes
                  </p>
                ))}
              {internal && (
                <Form
                  submit={(d) =>
                    run({
                      ...d,
                      seconds: Number(d.seconds),
                      submission_id: sid,
                      action: "correction",
                    })
                  }
                >
                  <input
                    name="seconds"
                    type="number"
                    required
                    placeholder="Correction in seconds (+/−)"
                  />
                  <input required name="note" placeholder="Correction reason" />
                  <button className="outline">Record correction</button>
                </Form>
              )}
              {pm && (
                <>
                  <hr />
                  <h3>Sign-offs and project history</h3>
                  {data.history.map((h, j) => (
                    <details key={j}>
                      <summary>
                        {timestamp(h.recorded_at)} · {h.display_name} ·{" "}
                        {h.action}
                      </summary>
                      {JSON.stringify(h.changes)}
                    </details>
                  ))}
                </>
              )}
            </>
          )}
          {dialog === "Excel exchange" && (
            <Suspense>
              <Exchange {...{ root, sid, read, bad }} />
            </Suspense>
          )}
        </Dialog>
      )}
      {error && (
        <button onClick={() => fail("")} className="warning">
          {error} ×
        </button>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
