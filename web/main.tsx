import React, {
  useState as state,
  useEffect as effect,
  useRef,
  lazy,
  Suspense,
} from "react";
import { createPortal } from "react-dom";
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
  MousePointer2,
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
  Map as MapIcon,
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
  ShieldCheck,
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
import Blueprint from "./Blueprint";
import { Comments, CommentsPane, initialQuery } from "./Comments";
import {
  Building2,
  Users,
  MapPin,
  BookOpen,
  ChartNoAxesColumn,
  MessageSquareText,
  CloudCheck,
  ArrowUpRight,
  Send,
  FolderClosed,
  Compass,
  ClipboardCheck,
  FileSpreadsheet,
  PanelLeftClose,
} from "lucide-react";

import "./style.css";
import { Attach } from "./Attachments";
import { Discussion, Quote, Editor, NewComment } from "./Discussion";
import { roles, UsersPanel } from "./Users";
import { Portfolio, ProjectFields } from "./Portfolio";
import { useFloating, WindowSlot, type Edge } from "./Floating";
import { FileTabs, useDocuments } from "./FileTabs";
import { useMarkup } from "./Markup";
import { useTabs } from "./Tabs";
import "./workspace.css";
import "./layout.css";
import { Tooltips, useWorkbench } from "./Workbench";
const Design = lazy(() => import("./Design"));
const Spatial = lazy(() => import("./Spatial"));
const Exchange = lazy(() => import("./Exchange"));
const logo = (
  <b className="brand">
    <i>
      <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
        <path fill="#1e54cc" d="M2 21l15 8 15-8v5l-15 8-15-8z" />
        <path fill="#5386f9" d="M2 13l15 8 15-8v5l-15 8-15-8z" />
        <path fill="#1d60ed" d="M2 9 17 1l15 8-15 8z" />
        <path fill="#83affe" d="M17 1v16L2 9z" />
      </svg>
    </i>
    ReviewDesk
  </b>
);

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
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
  caption = "",
}: any) {
  return (
    <button
      type="button"
      className={"icon" + (active ? " on" : "") + (caption ? " named" : "")}
      disabled={disabled}
      title={title}
      aria-label={title}
      onClick={click}
    >
      <I size={18} />
      {caption && <span>{caption}</span>}
    </button>
  );
}
function Dialog({ name, close, children }: any) {
  const box = useRef<HTMLDialogElement>(null);
  effect(() => {
    const el = box.current!;
    el.showModal();
    return () => el.close();
  }, []);

  return (
    <dialog
      aria-label={name}
      ref={box}
      className="scrim"
      onCancel={close}
      onClick={(e) => {
        if (e.target === box.current) close();
      }}
    >
      <section
        className={
          "modal" + (name === "Excel exchange" ? " exchangeModal" : "")
        }
      >
        <div className="row">
          <h2>{name}</h2>
          <span />
          <Icon title="Close" icon={X} click={close} />
        </div>
        {children}
      </section>
    </dialog>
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
    [pid, project] = state(location.pathname.split("/")[2] || ""),
    [dialog, show] = state("");
  const load = async () => {
    const m = await api("me");
    user(m);
  };
  effect(() => {
    api("config").then(config);
    load().catch(() => user(null));
  }, []);
  function change(id) {
    localStorage.setItem("project:" + me.id, id);
    location.assign(id ? "/projects/" + id : "/projects");
  }
  function signout() {
    if (
      Object.keys(sessionStorage).some(
        (k) => k.includes("/designs:") || k.startsWith("draft-"),
      ) &&
      !confirm("Signing out will discard unsaved drafts in this tab. Continue?")
    )
      return;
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
      <main className="welcome signin">
        <div className="art">
          <Blueprint />
        </div>
        <section>
          {logo}
          <h1>Welcome back</h1>
          <p>Access your design review workspace.</p>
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
      {!pid && (
        <option value="" disabled>
          Choose project
        </option>
      )}
      {pid && <option value="">All projects…</option>}
      {me.projects.map((x) => (
        <option key={x.id} value={x.id}>
          {x.title}
        </option>
      ))}
    </select>
  );
  const head = (
    <>
      <a
        href="/projects"
        className="projectsHome"
        aria-label="All projects"
        title="All projects"
      >
        {logo}
      </a>
      <b className="divider" />
      <div className="projectSelect">
        <Building2 size={18} />
        {projects}
        <ChevronDown size={15} />
      </div>
      {me.manager && (pid || !me.projects.length) && (
        <Icon title="New project" icon={Plus} click={() => show("project")} />
      )}
    </>
  );
  const account = (
    <>
      {me.manager && (
        <Icon
          title="Manage users"
          icon={ShieldCheck}
          click={() => show("users")}
        />
      )}
      <button className="profile" onClick={() => show("account")}>
        <i>{initials(me.display_name)}</i>
        <div>
          {me.display_name}
          <small>{roles[current?.role] || "Account"}</small>
        </div>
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
        <details>
          <summary>Project information</summary>
          <ProjectFields />
        </details>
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
          {!pid && me.projects.length ? (
            <Portfolio
              change={change}
              create={me.manager ? () => show("project") : undefined}
              load={load}
            />
          ) : (
            <main className="welcome">
              <section>
                <h1>{pid ? "Project unavailable" : "Start a review"}</h1>
                {setup}
              </section>
            </main>
          )}
        </>
      )}
      {dialog && (
        <Dialog
          name={
            dialog === "users"
              ? "Manage users"
              : dialog === "account"
                ? "Account"
                : "New project"
          }
          close={() => show("")}
        >
          {dialog === "users" ? (
            <UsersPanel
              me={me}
              pid={pid}
              oidc={conf.oidc}
              refresh={async () => {
                await load();
                window.dispatchEvent(new Event("membersChanged"));
              }}
            />
          ) : dialog === "account" ? (
            <>
              {me.display_name}
              {me.manager && (
                <button className="outline" onClick={() => show("users")}>
                  <ShieldCheck size={16} />
                  Manage users
                </button>
              )}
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
  const floats = useFloating("windows:" + pid + ":" + me.id);
  const splitKey = "drawings:" + pid + ":" + me.id;
  const [savedSplit] = state(() => {
    try {
      return JSON.parse(localStorage.getItem(splitKey) || "{}") || {};
    } catch {
      return {};
    }
  });
  const [stacked, stack] = state(!!savedSplit.stacked);
  const [w, set] = state<Workspace>(),
    [error, fail] = state(""),
    [status, say] = state("Saved"),
    docs = useDocuments("files:" + pid + ":" + me.id, floats),
    views = docs.views,
    [side, activate] = state(0),
    [split, divide] = state(
      !!savedSplit.split && !location.pathname.split("/")[4],
    ),
    [ratio, resize] = state<number>(
      savedSplit.ratio >= 20 && savedSplit.ratio <= 80 ? savedSplit.ratio : 50,
    );
  effect(() => {
    try {
      localStorage.setItem(splitKey, JSON.stringify({ split, stacked, ratio }));
    } catch {}
  }, [split, stacked, ratio]);
  const entry = location.pathname.split("/")[3];

  const tabs = useTabs(
    "tabs:" + me.id + ":" + pid,
    ["pm", "reviewer"].includes(me.projects.find((x) => x.id === pid)?.role),
    entry,
    floats,
  );
  const log = tabs.visible.includes("log") || tabs.detached("log"),
    cad = tabs.focus === "cad" || tabs.detached("cad");
  const showLog = (v: boolean) => tabs.open(v ? "log" : "review");
  const layout = useWorkbench(
    me.id + ":" + pid,
    tabs.dual && !tabs.detached("review"),
    floats,
  );
  const { left, tree, right, thread, register, table } = layout;
  const [commentQuery, setCommentQuery] = state(initialQuery);
  const [dialogWindow, owner] = state<Window>();
  function show(name: string) {
    if (name && !dialog)
      owner(
        [...floats.windows.values()].find(
          (w) => !w.closed && w.document.hasFocus(),
        ),
      );
    setDialog(name);
  }
  const [tool, use] = state("pan"),
    [hidden, hide] = state(false),
    [dialog, setDialog] = state(""),
    [open, expand] = state(""),
    [filter, queue] = state("all");
  const [item, select] = state(""),
    [aid, highlight] = state(""),
    [query, search] = state(""),
    [hits, results] = state<any[]>([]),
    [prior, match] = state(""),
    [reply, write] = state(""),
    [targetId, quote] = state(""),
    [drawing, context] = state<any>(),
    [requested, requestDrawing] = state<{ id: string }>(),
    [action, choose] = state("reply");
  const [draft, edit] = state<any>(() =>
    JSON.parse(sessionStorage.getItem(store) || "null"),
  );
  const [replyFiles, attachReply] = state<File[]>([]),
    [draftFiles, attachDraft] = state<File[]>([]);
  const pendingReply = !!reply || replyFiles.length > 0;
  const [saving, busy] = state(false);
  effect(() => {
    if (location.pathname.split("/")[4] || draft) thread(true);
  }, []);
  const input = useRef<HTMLInputElement>(null);
  const retry = useRef({ body: "", id: "", files: [] as File[] });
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
        const start = docs.initialize(v, data, !!i);
        select(issue?.id || "");
        highlight(anchor?.id || "");
        expand(start.file_id || "");
      })
      .catch(bad);
  }, []);
  effect(() => {
    const refresh = () => {
      read().catch(bad);
    };
    window.addEventListener("membersChanged", refresh);
    return () => window.removeEventListener("membersChanged", refresh);
  }, [root]);
  const [updates, notify] = state(false);
  const [markRevision, syncMarks] = state(0);
  const [openDiscussion, focusDiscussion] = state(false);
  effect(() => {
    if (openDiscussion) {
      thread(true);
      focusDiscussion(false);
    }
  }, [openDiscussion]);
  effect(() => {
    if (!w || saving) return;
    let live = true;
    const version = w.issues.reduce((n, i) => n + i.version, 0);
    async function check() {
      if (
        document.hidden &&
        ![...floats.windows.values()].some(
          (win) => !win.closed && !win.document.hidden,
        )
      )
        return;
      try {
        const a = await api(root + "/activity");
        if (!live) return;
        syncMarks(a.markups);
        const changed =
          a.role !== w!.role ||
          a.threads !== w!.issues.length ||
          a.changes !== version;
        if (!changed) {
          notify(false);
          return;
        }
        if (a.role !== w!.role) {
          location.reload();
          return;
        }
        if (pendingReply || draft || action !== "reply" || dialog || targetId) {
          notify(true);
          return;
        }
        const next = await api(root);
        if (live) {
          set(next);
          notify(false);
        }
      } catch (e) {
        if (live) bad(e);
      }
    }
    const timer = setInterval(check, 10000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [root, w, pendingReply, draft, action, saving, dialog, targetId]);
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
      if (pendingReply || draft || dialog === "New comment") {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pendingReply, draft, dialog]);
  const clock = w?.sessions.find((x) => x.user_id === me.id && !x.ended_at);
  effect(() => {
    if (!clock) return;
    let last = Date.now();
    const active = () => {
      last = Date.now();
    };
    const timer = setInterval(() => {
      const pause =
        Date.now() - last > 120000 ||
        (document.hidden &&
          ![...floats.windows.values()].some(
            (win) => !win.closed && !win.document.hidden,
          ));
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
    window.addEventListener("satelliteActive", active);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pointermove", active);
      window.removeEventListener("keydown", active);
      window.removeEventListener("satelliteActive", active);
    };
  }, [clock?.id]);
  function from(a: Anchor, focus = true): View {
    return {
      ...fresh(a.submission_id),
      file_id: a.file_id,
      page_id: a.page_id,
      kind: a.kind,
      zoom: focus && a.geometry.scope !== "sheet" ? 1.65 : 1,
      rotation: a.geometry.rotation || 0,
      focus: focus ? a : undefined,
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
  const ink = useMarkup({
    markRevision,
    root,
    pid,
    views,
    side,
    tool,
    use,
    me,
    w,
    hide,
    hidden,
    fail,
    show,
    split,
    rotation: docs.rotation,
  });
  function go(v: View, n = side, push = true) {
    if (v.page_id && v.page_id !== views[n]?.page_id) v = docs.orient(v);
    docs.move(n, v, push);
    focusFile(v, n);
  }
  function focusFile(v: View, n: number) {
    activate(n);
    if (n === 1) divide(true);
    expand(v.file_id || "");
  }
  function history(back: boolean) {
    const v = docs.navigate(side, back);
    if (v) focusFile(v, side);
  }
  function turn(delta: number, n = side) {
    const page = w?.pages.find((x) => x.id === views[n].page_id);
    const pg = w?.pages.find(
      (x) =>
        x.file_id === page?.file_id &&
        x.page_no === (page?.page_no || 0) + delta,
    );
    if (pg) go(fresh(views[n].submission_id, pg), n);
  }
  function undo() {
    if (draft) edit({ ...draft, anchors: draft.anchors.slice(0, -1) });
  }
  effect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        (e.currentTarget === window &&
          (floats.active
            ? ["cad", "log"].includes(floats.active)
            : tabs.focus !== "review")) ||
        dialog ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.key === "Escape") {
        if (ink.editing) {
          ink.cancelEdit();
          return;
        }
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
      if (
        (e.target as HTMLElement).isContentEditable ||
        e.defaultPrevented ||
        e.isComposing
      )
        return;
      if (
        ink.canDelete &&
        (e.key === "Delete" || e.key === "Backspace") &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        e.preventDefault();
        if (!e.repeat) ink.deleteSelected();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        if (ink.editing) return;
        if (ink.canUndoDelete && !e.shiftKey) {
          void ink.undoDelete();
          return;
        }
        if (ink.template) {
          if (e.shiftKey) ink.redo();
          else ink.undo();
        } else undo();
      } else if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key === "f")) {
        e.preventDefault();
        if (layout.narrow) thread(false);
        tree(true);
        setTimeout(() => input.current?.focus(), 10);
      } else if (e.key.toLowerCase() === "p" && internal) use("point");
      else if (
        e.key.toLowerCase() === "v" &&
        internal &&
        page &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      )
        ink.startEdit();
      else if (e.key === "ArrowRight") turn(1);
      else if (e.key === "ArrowLeft") turn(-1);
    };
    const targets = [
      window,
      ...[...floats.windows]
        .filter(([id]) => id !== "cad" && id !== "log")
        .map(([, win]) => win),
    ];
    targets.forEach((win) => win.addEventListener("keydown", key));
    return () =>
      targets.forEach((win) => win.removeEventListener("keydown", key));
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
    data.members.find((x) => x.id === id)?.display_name ||
    (id ? "Former member" : "Unassigned");
  async function run(
    { files = [], ...d }: any,
    ok?: (r: any, w: Workspace) => void,
  ) {
    if (saving) return;
    busy(true);
    say("Saving…");
    fail("");
    try {
      const body = JSON.stringify(d);
      if (
        retry.current.body !== body ||
        files.length !== retry.current.files.length ||
        retry.current.files.some((file, i) => file !== files[i])
      )
        retry.current = { body, id: uid(), files };
      const command = { project_id: pid, ...d, request_id: retry.current.id };
      const form = new FormData();
      if (files.length) {
        form.append("payload", JSON.stringify(command));
        for (const file of files) form.append("files", file);
      }
      const r = files.length
        ? await api("command/files", form)
        : await api("command", command);
      const updated = await read();
      retry.current = { body: "", id: "", files: [] };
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
    if (pendingReply && i !== item) {
      fail("Save or clear your response before switching issues.");
      return;
    }
    showLog(false);
    const target =
      a ||
      data.anchors.find((x) => x.issue_id === i && x.purpose === "origin") ||
      data.anchors.find((x) => x.issue_id === i);
    if (item !== i) quote("");
    select(i);
    if (layout.narrow) tree(false);
    thread(true);
    highlight(target?.id || "");
    match("");
    if (item !== i) choose("reply");
    if (target && move) go(from(target), n);
  }
  const designThreads = new Map<string, Set<string>>();
  for (const event of data.events) {
    const id = event.changes.drawing?.id;
    if (id) {
      if (!designThreads.has(id)) designThreads.set(id, new Set());
      designThreads.get(id)!.add(event.issue_id);
    }
  }
  function sheetThreads(v: View) {
    return new Set(
      data.anchors
        .filter(
          (a) =>
            a.page_id === v.page_id &&
            a.submission_id === v.submission_id &&
            !!v.page_id,
        )
        .map((a) => a.issue_id),
    );
  }
  function showDrawing(design?: any) {
    context(design);
    fail("");
    show("Drawing comments");
  }
  function pickDrawing(id: string, a?: Anchor) {
    if (pendingReply || draft) {
      fail("Finish the open draft or reply in Review first.");
      return;
    }
    show("");
    fail("");
    pick(id, a);
    if (drawing && tabs.wide) {
      tabs.pair("review", "cad");
      focusDiscussion(true);
    }
  }
  function newComment(design?: any) {
    if (pendingReply || draft) {
      fail(
        "Finish the open draft or reply in Review before starting a comment.",
      );
      return;
    }
    context(design);
    fail("");
    show("New comment");
  }
  function begin(target?: Issue) {
    if (pendingReply) {
      fail("Finish your reply first.");
      return;
    }
    showLog(false);
    edit({
      issue_id: target?.id,
      version: target?.version,
      submission_id: sid,
      anchors: [],
      body: "",
      assigned_to: "",
      area: "",
    });
    if (layout.narrow) tree(false);
    thread(true);
  }
  function mark(a: Anchor) {
    if (!internal) return;
    if (pendingReply) {
      fail("Finish your reply before adding a location.");
      return;
    }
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
    if (layout.narrow) tree(false);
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
  function dockFile(n: number, i: number, edge?: Edge, whole = false) {
    const dest = edge === "bottom" || edge === "right" ? 1 : 0;
    const view = docs.groups[n].items[i].view;
    docs.transfer(n, i, dest, undefined, split || !edge, whole);
    if (edge) {
      stack(edge === "top" || edge === "bottom");
      divide(true);
    }
    focusFile(view, dest);
  }
  function detachFile(n: number, i: number, id: string) {
    docs.transfer(n, i, -1, id);
    activate(docs.groups.length);
  }
  function closeDrawing(n: number) {
    if (!split) {
      go(fresh(sid), n);
      return;
    }
    if (n === 0) {
      docs.swap();
    }
    divide(false);
    activate(0);
    expand(views[1 - n].file_id || "");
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
        style={{ flex: split && n < 2 ? (n === 0 ? ratio : 100 - ratio) : 1 }}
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
          <small>{sName(findSub(v.submission_id))}</small>
          <FileTabs
            docs={docs}
            data={data}
            n={n}
            focus={(v) => focusFile(v, n)}
            drag={(e, i) => {
              const id = "file-" + docs.groups[n].items[i].key;
              if (n >= 2 && docs.groups[n].items.length === 1) {
                floats.drag(
                  e,
                  docs.groups[n].floating!,
                  (edge) => dockFile(n, i, edge, true),
                  true,
                );
                return;
              }
              floats.drag(
                e,
                id,
                (edge) => dockFile(n, i, edge),
                false,
                () => detachFile(n, i, id),
              );
            }}
            detach={(i) => {
              const whole = n >= 2 && docs.groups[n].items.length === 1;
              const id = whole
                ? docs.groups[n].floating!
                : "file-" + docs.groups[n].items[i].key;
              if (!whole) detachFile(n, i, id);
              floats.open(id, true);
            }}
          />
          {pg && (
            <button
              className="threadCount"
              aria-label={"Comments on " + label(pg)}
              title="Drawing comments"
              onClick={() => {
                activate(n);
                showDrawing();
              }}
            >
              <MessageSquareText size={15} />
              {sheetThreads(v).size}
            </button>
          )}
          {n < 2 && (split || v.file_id || v.kind === "map") && (
            <Icon
              title={
                split
                  ? n
                    ? "Close right drawing"
                    : "Close left drawing"
                  : "Close drawing"
              }
              icon={X}
              click={() => closeDrawing(n)}
            />
          )}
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
            tool={tool.startsWith("ink:") && !ink.template ? "pan" : tool}
            template={ink.template}
            strokes={ink.marks(v)}
            editor={ink.editor(v)}
            onInk={(m) => ink.add(v, m)}
            onPick={(a) => pick(a.issue_id!, a, n, false)}
            canMove={(a) =>
              internal &&
              !saving &&
              (!a.id ||
                (!draft &&
                  !pendingReply &&
                  data.issues.some(
                    (i) =>
                      i.id === a.issue_id &&
                      !["closed", "withdrawn"].includes(i.status),
                  ) &&
                  !data.events.some((e) => e.evidence_id === a.id)))
            }
            onMove={(a, points) => {
              if (!a.id) {
                edit({
                  ...draft,
                  anchors: draft.anchors.map((x) =>
                    x.geometry === a.geometry
                      ? { ...x, geometry: { ...x.geometry, points } }
                      : x,
                  ),
                });
                return;
              }
              const issue = data.issues.find((i) => i.id === a.issue_id)!;
              void run(
                {
                  action: "move",
                  issue_id: issue.id,
                  version: issue.version,
                  anchor_id: a.id,
                  position: points[0],
                },
                () => {
                  select(issue.id);
                  quote("");
                  choose("reply");
                  match("");
                  highlight(a.id!);
                  say("Marker moved");
                },
              );
            }}
            onZoom={(zoom, center) => go({ ...v, zoom, center }, n, false)}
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
                : "Open Documents to choose a file."}
            </p>
            {docs.current[n].back.length > 0 && (
              <button
                className="outline"
                onClick={() => {
                  const previous = docs.navigate(n, true);
                  if (previous) focusFile(previous, n);
                }}
              >
                Reopen drawing
              </button>
            )}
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
              click={() => turn(-1, n)}
            />
            Page {pg.page_no} of {f?.pages}
            <Icon
              title="Next page"
              icon={ChevronRight}
              click={() => turn(1, n)}
            />
            {pg.ocr && "OCR"}
            {(v.rotation !== 0 || docs.rotation(v) !== undefined) && (
              <>
                <button
                  title="Remember this orientation for this page on this device"
                  aria-label="Save page rotation"
                  disabled={docs.rotation(v) === v.rotation}
                  onClick={() => {
                    try {
                      docs.remember(v);
                      say("Rotation saved");
                    } catch {
                      fail("Allow local storage to remember rotation.");
                    }
                  }}
                >
                  <RotateCw size={14} />
                  {v.rotation}°{" "}
                  {docs.rotation(v) === v.rotation ? "saved" : "· Save"}
                </button>
                <button
                  title="Clear saved rotation and restore original orientation"
                  aria-label="Reset page rotation"
                  onClick={() => {
                    try {
                      docs.remember(v, true);
                      say("Original rotation");
                    } catch {
                      fail("Could not clear rotation.");
                    }
                  }}
                >
                  Reset
                </button>
              </>
            )}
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
          <Attach files={draftFiles} change={attachDraft} disabled={saving} />
          {draftFiles.length > 0 && (
            <small>
              Draft files stay internal. Choose Issue to share them with the
              assigned consultant.
            </small>
          )}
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
            attachDraft([]);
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
              run({ ...draft, action: a, files: draftFiles }, (r, d) => {
                edit(null);
                attachDraft([]);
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
  const messages = data.events
    .filter((e) => e.issue_id === item)
    .sort((a, b) => a.event_version - b.event_version)
    .map((e) =>
      e.action === "create" && !e.changes.body
        ? { ...e, changes: { ...e.changes, body: current?.body } }
        : e,
    );
  const target = messages.find((e) => e.id === targetId);
  const linked = messages[0]?.changes.drawing;
  const source = messages[0]?.changes.source_row;
  const referencedPages = () => {
    if (!current || !source?.Sheets) return [];
    const ids = new Set(
      data.files
        .filter(
          (f) =>
            f.submission_id === current.origin_id && f.processing === "ready",
        )
        .map((f) => f.id),
    );
    const tokens = new Set<string>(
      source.Sheets.split(/[,;\n]+/)
        .map((t: string) => t.trim().toUpperCase())
        .filter(Boolean),
    );
    return [...tokens].flatMap((token) => {
      const matches = data.pages.filter(
        (pg) =>
          ids.has(pg.file_id) &&
          [pg.sheet_no, pg.printed_label].some(
            (v) => v?.trim().toUpperCase() === token,
          ),
      );
      return matches.length === 1 ? matches : [];
    });
  };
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
            reply_to: target?.id,
            note: reply,
            body: reply,
            files: replyFiles,
          },
          () => {
            attachReply([]);
            write("");
            quote("");
            if (["reply", "note"].includes(action))
              requestAnimationFrame(() => {
                const el = document.querySelector(".thread .detail");
                if (el) el.scrollTop = el.scrollHeight;
              });
            choose("reply");
          },
        )
      }
    >
      <select
        aria-label="Thread action"
        disabled={saving || replyFiles.length > 0}
        value={action}
        onChange={(e) => {
          quote("");
          choose(e.target.value);
        }}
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
      {updates && (
        <button
          type="button"
          className="blue"
          onClick={() =>
            read()
              .then(() => notify(false))
              .catch(bad)
          }
        >
          Load new activity · keep draft
        </button>
      )}
      {target && <Quote event={target} cancel={() => quote("")} />}
      {action !== "assign" && (
        <>
          <Editor
            key={String(current.version) + item + ":" + action + ":" + targetId}
            placeholder={
              action === "reply"
                ? "Write a reply…"
                : action === "note"
                  ? "Internal only…"
                  : "Text or reason…"
            }
            value={reply}
            change={write}
          />
          <Attach files={replyFiles} change={attachReply} disabled={saving} />
          {!!replyFiles.length && (
            <small>Remove files to change the review action.</small>
          )}
        </>
      )}
      <div className="row">
        <small>
          {action === "note" ||
          action === "edit" ||
          (current.status === "draft" && action !== "issue")
            ? "Internal only"
            : "Shared"}
        </small>
        <span />
        {(pendingReply || target) && (
          <button
            type="button"
            onClick={() => {
              write("");
              attachReply([]);
              quote("");
              choose("reply");
            }}
          >
            Cancel
          </button>
        )}
        <button
          disabled={
            saving || (["note", "reply"].includes(action) && !reply.trim())
          }
          title="Ctrl / ⌘ + Enter"
          className="primary"
        >
          <Send size={15} />
          {action === "reply" ? "Comment" : "Save " + action}
        </button>
      </div>
    </Form>
  );
  const threadView = current ? (
    <>
      <div className="scroll detail" key={item}>
        <div className="row">
          <h2>#{current.number}</h2>
          <small className={"badge " + current.status}>
            {badge[current.status]}
          </small>
          <span />
          {messages.length > 0 && (
            <button
              className="threadCount"
              title="Jump to conversation"
              aria-label="Jump to conversation"
              onClick={() =>
                document
                  .querySelector(".conversation")
                  ?.scrollIntoView({ block: "start" })
              }
            >
              <MessageSquareText size={15} />
              {messages.length}
            </button>
          )}
          <Icon
            title="Copy issue link"
            icon={Link2}
            click={() => copy(anchors.find((a) => a.id === aid))}
          />
        </div>
        <h3>{current.functional_area || "Review comment"}</h3>
        <small>
          {messages[0]?.changes.source_row?.Reviewer ||
            (messages[0]?.event_version === 1
              ? messages[0].display_name
              : userName(current.author_id))}{" "}
          · {source ? "Imported " : ""}
          {timestamp(current.created_at)}
        </small>
        <p className="body">{current.body}</p>
        {source && (
          <div className="sourceInfo">
            <strong>
              <FileSpreadsheet size={14} />{" "}
              {source["No."] ? "Original #" + source["No."] : "From Excel"}
            </strong>
            <small>
              {[source.Workbook, source.Worksheet, source.Cell]
                .filter(Boolean)
                .join(" · ")}
            </small>
            <div>
              {[source.Document, source.Sheets].filter(Boolean).join(" · ")}
            </div>
            {referencedPages().map((pg) => (
              <button
                className="blue"
                key={pg.id}
                title="View the indexed sheet without changing linked locations"
                onClick={() => {
                  go(fresh(current.origin_id, pg));
                  if (layout.narrow) thread(false);
                }}
              >
                View {label(pg)} <ArrowUpRight size={14} />
              </button>
            ))}
            {source.Response && (
              <details>
                <summary>Original response</summary>
                <p>{source.Response}</p>
              </details>
            )}
          </div>
        )}
        {messages[0]?.changes.scope === "review" && (
          <p className="hint">
            Entire review · {sName(findSub(current.origin_id))}
          </p>
        )}
        {internal && linked && (
          <button
            className="blue"
            title="Open current drawing"
            onClick={() => {
              requestDrawing({ id: linked.id });
              if (tabs.wide) {
                tabs.pair("review", "cad");
                focusDiscussion(true);
              } else tabs.open("cad");
            }}
          >
            <Compass size={16} />
            {linked.title} · v{linked.version} <ArrowUpRight size={15} />
          </button>
        )}
        <div className="person">
          <i>{initials(userName(current.assigned_to))}</i>
          <div>
            <small>Assigned to</small>
            {userName(current.assigned_to)}
          </div>
        </div>
        <hr />
        <div className="row">
          <strong>Linked locations</strong>
          <small className="count">{anchors.length}</small>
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
            <button
              onClick={() => {
                pick(item, a);
                if (layout.narrow) thread(false);
              }}
            >
              {a.kind === "model" ? (
                <Box size={16} />
              ) : a.kind === "map" ? (
                <MapPin size={16} />
              ) : a.geometry.scope === "sheet" ? (
                <Sheet size={16} />
              ) : a.geometry.shape === "box" ? (
                <BookOpen size={16} />
              ) : (
                <MapPin size={16} />
              )}
              <b>{a.label}</b>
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
        <Discussion
          events={messages}
          canReply={(internal || external) && !replyFiles.length && !saving}
          reply={(e) => {
            quote(e.id);
            choose(e.visibility === "internal" ? "note" : "reply");
            requestAnimationFrame(() =>
              document
                .querySelector<HTMLTextAreaElement>(".composer textarea")
                ?.focus(),
            );
          }}
          initials={initials}
          timestamp={timestamp}
          evidence={(id) =>
            pick(
              item,
              anchors.find((a) => a.id === id),
            )
          }
        />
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
  const pageCount = files
    .filter((f) => f.kind === "pdf")
    .reduce((n, f) => n + (f.pages || 0), 0);
  const reviewed = data.completed.filter((x) => x.submission_id === sid).length;
  const nav = (
    <nav aria-label="Project sections">
      {tabs.bar(data.issues.length)}
      <button
        aria-label="Project summary"
        onClick={() => show("Project summary")}
      >
        <ChartNoAxesColumn size={17} />
        Summary
      </button>
      {pm && (
        <>
          <button
            aria-label="Excel exchange"
            onClick={() => show("Excel exchange")}
          >
            <FileSpreadsheet size={17} />
            Excel
          </button>
          <button
            aria-label="Project team"
            onClick={() => show("Project team")}
          >
            <Users size={17} />
            Team
          </button>
        </>
      )}
    </nav>
  );
  return (
    <>
      <Tooltips />
      {[...floats.windows].map(
        ([id, win]) =>
          !win.closed && createPortal(<Tooltips />, win.document.body, id),
      )}
      {floats.overlay}
      <header className="projectHeader">
        {head}
        {nav}
        <span />
        <button
          className="stage"
          title="Manage submission"
          onClick={() => show("Documents")}
        >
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
        <b className="divider" />
        {account}
      </header>
      <div
        className={
          tabs.dual
            ? "workspaces dual" + (tabs.stacked ? " stacked" : "")
            : "workspaces"
        }
        style={tabs.style}
      >
        {tabs.empty}
        {tabs.divider}
        {internal &&
          tabs.mounted &&
          tabs.slot(
            "cad",
            <div {...tabs.pane("cad")}>
              <Suspense
                fallback={
                  <div className="empty">Opening design workspace…</div>
                }
              >
                <Design
                  active={
                    tabs.detached("cad")
                      ? floats.active === "cad" || floats.windows.has("cad")
                      : cad && !floats.active
                  }
                  dual={tabs.dual}
                  comment={newComment}
                  discussions={designThreads}
                  showDrawing={showDrawing}
                  requested={requested}
                  root={root}
                  userId={me.id}
                  project={me.projects.find((x) => x.id === pid)?.title}
                />
              </Suspense>
            </div>,
          )}
        {tabs.slot(
          "review",
          <div className="review" {...tabs.pane("review")}>
            <div
              className="ribbon"
              role="toolbar"
              aria-label="Review tools"
              data-collapsed={layout.collapsed}
            >
              <div className="ribbonGroup" data-caption="Workspace">
                <Icon
                  title="Toggle files"
                  active={left}
                  icon={PanelLeft}
                  click={() => {
                    if (layout.narrow) thread(false);
                    tree(!left);
                  }}
                />
                <Icon
                  title="Toggle thread"
                  icon={PanelRight}
                  active={right}
                  click={() => {
                    if (layout.narrow) tree(false);
                    thread(!right);
                  }}
                />
                <Icon
                  title="Toggle issue register"
                  icon={Table2}
                  active={register}
                  click={() => table(!register)}
                />
                {layout.menu}
              </div>
              <div className="ribbonGroup" data-caption="Navigate">
                <Icon
                  icon={ArrowLeft}
                  title="Back"
                  click={() => history(true)}
                />
                <Icon
                  icon={ArrowRight}
                  title="Forward"
                  click={() => history(false)}
                />
              </div>
              <div className="ribbonGroup" data-caption="Review">
                {internal && (
                  <Icon
                    title="Select markup (V)"
                    icon={MousePointer2}
                    active={tool === "edit"}
                    disabled={!page}
                    click={ink.startEdit}
                  />
                )}
                {[
                  ["pan", "Pan", Hand],
                  ["text", "Select text", TextSelect],
                  ["point", "Pin (P)", Pin],
                  ["box", "Rectangle", Square],
                  ["arrow", "Arrow", MoveUpRight],
                ].map(([key, title, I]: any, j) => (
                  <Icon
                    key={key}
                    caption={["Pan", "Text", "Pin", "Box", "Arrow"][j]}
                    disabled={!page || (j > 1 && !internal)}
                    title={title}
                    icon={I}
                    active={tool === key}
                    click={() => {
                      if (layout.narrow) {
                        tree(false);
                        thread(false);
                      }
                      use(key);
                    }}
                  />
                ))}
                <Icon
                  title={
                    ink.canUndoDelete
                      ? "Undo deleted annotation"
                      : "Undo markup"
                  }
                  icon={Undo2}
                  disabled={!draft?.anchors.length && !ink.canUndoDelete}
                  click={ink.canUndoDelete ? ink.undoDelete : undo}
                />
                <Icon
                  title="Toggle annotations"
                  icon={hidden ? EyeOff : Eye}
                  click={() => hide(!hidden)}
                />
              </div>
              <div className="ribbonGroup" data-caption="View">
                <Icon
                  title="Zoom out"
                  disabled={!page}
                  icon={Minus}
                  click={() =>
                    go({ ...view, zoom: Math.max(0.5, view.zoom / 1.25) })
                  }
                />
                <button
                  title="Fit page"
                  disabled={!page}
                  aria-label="Fit page"
                  onClick={() =>
                    go({
                      ...view,
                      zoom: 1,
                      center: undefined,
                      focus: undefined,
                    })
                  }
                >
                  {Math.round(view.zoom * 100)}%
                </button>
                <Icon
                  title="Zoom in"
                  disabled={!page}
                  icon={Plus}
                  click={() =>
                    go({ ...view, zoom: Math.min(10, view.zoom * 1.25) })
                  }
                />
                <Icon
                  title="Rotate"
                  disabled={!page}
                  icon={RotateCw}
                  click={() =>
                    go({ ...view, rotation: (view.rotation + 90) % 360 })
                  }
                />
                <Icon
                  title="Split view"
                  caption="Split"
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
                  click={() => {
                    const doc =
                      floats.windows.get("review")?.document || document;
                    if (doc.fullscreenElement) void doc.exitFullscreen();
                    else void doc.documentElement.requestFullscreen();
                  }}
                />
              </div>
              {ink.buttons && (
                <div className="ribbonGroup" data-caption="Annotate">
                  {ink.buttons}
                </div>
              )}
              <div className="ribbonEnd">
                <small className="saved">
                  {status === "Saved" && <CloudCheck size={16} />} {status}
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
                  <Icon
                    title="New comment"
                    caption="Comment"
                    icon={MessageSquareText}
                    click={() => newComment()}
                  />
                )}
                {internal && (
                  <button
                    className="primary"
                    aria-label="New issue"
                    title="New issue"
                    disabled={!!draft || pendingReply}
                    onClick={() => {
                      begin();
                      use("point");
                    }}
                  >
                    <Plus size={16} />
                    <span>New issue</span>
                  </button>
                )}
              </div>
              <button
                className="fold"
                aria-expanded={!layout.collapsed}
                title={layout.collapsed ? "Expand ribbon" : "Collapse ribbon"}
                aria-label={
                  layout.collapsed ? "Expand ribbon" : "Collapse ribbon"
                }
                onClick={layout.collapse}
              >
                {layout.collapsed ? (
                  <>
                    <ChevronDown size={16} />
                    Tools
                  </>
                ) : (
                  <ChevronUp size={16} />
                )}
              </button>
            </div>
            {layout.frame(
              <main className="center">
                {side < 2 && ink.panel}
                {ink.failed}
                <div className={stacked ? "panes stacked" : "panes"}>
                  {pane(views[0], 0)}
                  {split && (
                    <>
                      <div
                        className="handle"
                        role="separator"
                        aria-label="Resize drawing split"
                        aria-orientation={stacked ? "horizontal" : "vertical"}
                        aria-valuemin={20}
                        aria-valuemax={80}
                        aria-valuenow={Math.round(ratio)}
                        tabIndex={0}
                        onDoubleClick={() => resize(50)}
                        onKeyDown={(e) => {
                          if (
                            ["ArrowLeft", "ArrowRight", "Home"].includes(e.key)
                          ) {
                            e.preventDefault();
                            e.stopPropagation();
                            resize(
                              e.key === "Home"
                                ? 50
                                : Math.max(
                                    20,
                                    Math.min(
                                      80,
                                      ratio + (e.key === "ArrowLeft" ? -2 : 2),
                                    ),
                                  ),
                            );
                          }
                        }}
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
                                Math.min(
                                  80,
                                  stacked
                                    ? (100 * (e.clientY - r.top)) / r.height
                                    : (100 * (e.clientX - r.left)) / r.width,
                                ),
                              ),
                            );
                          }
                        }}
                      />
                      {pane(views[1], 1)}
                    </>
                  )}
                </div>
                {docs.groups.slice(2).map((g, j) => {
                  const n = j + 2,
                    v = views[n],
                    pg = data.pages.find((p) => p.id === v.page_id);
                  return (
                    <WindowSlot
                      key={g.floating}
                      floats={floats}
                      id={g.floating!}
                      title={pg ? label(pg) : "Drawing"}
                      onDock={(edge) => dockFile(n, g.at, edge, true)}
                    >
                      <div
                        className="floatingDrawing review"
                        onPointerDownCapture={() => activate(n)}
                      >
                        <div className="ribbon detachedTools">
                          <Icon
                            title="Pan"
                            icon={Hand}
                            click={() => use("pan")}
                          />
                          <Icon
                            title="Zoom out"
                            icon={Minus}
                            click={() =>
                              go(
                                { ...v, zoom: Math.max(0.5, v.zoom / 1.25) },
                                n,
                              )
                            }
                          />
                          <button
                            title="Fit page"
                            onClick={() =>
                              go(
                                {
                                  ...v,
                                  zoom: 1,
                                  center: undefined,
                                  focus: undefined,
                                },
                                n,
                              )
                            }
                          >
                            {Math.round(v.zoom * 100)}%
                          </button>
                          <Icon
                            title="Zoom in"
                            icon={Plus}
                            click={() =>
                              go({ ...v, zoom: Math.min(10, v.zoom * 1.25) }, n)
                            }
                          />
                          <Icon
                            title="Rotate"
                            icon={RotateCw}
                            click={() =>
                              go({ ...v, rotation: (v.rotation + 90) % 360 }, n)
                            }
                          />
                          {side === n && ink.buttons}
                        </div>
                        {side === n && ink.panel}
                        {pane(v, n)}
                      </div>
                    </WindowSlot>
                  );
                })}
              </main>,
              {
                files: (
                  <aside className="files">
                    <div className="submissionTools">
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
                      {pm && (
                        <Icon
                          title="Upload"
                          icon={Upload}
                          click={() => show("Documents")}
                        />
                      )}
                    </div>
                    <div className="find">
                      <Search size={15} />
                      <input
                        ref={input}
                        placeholder="Find sheet or text"
                        aria-label="Find sheet or text"
                        value={query}
                        onChange={(e) => search(e.target.value)}
                      />
                      {!query && <kbd>/</kbd>}
                      {query && (
                        <Icon title="Clear" icon={X} click={() => search("")} />
                      )}
                    </div>
                    {pageCount > 0 && internal && (
                      <div className="progress">
                        <div className="row">
                          Pages reviewed
                          <span />
                          <b>
                            {reviewed} / {pageCount}
                          </b>
                        </div>
                        <progress max={pageCount} value={reviewed} />
                      </div>
                    )}
                    <div className="scroll">
                      {query && !hits.length && !pending && (
                        <p className="noHits">No matching pages</p>
                      )}
                      {pending && (
                        <p className="hint">Indexing · Search incomplete</p>
                      )}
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
                                  onClick={() => {
                                    if (layout.narrow) tree(false);
                                    go(
                                      fresh(f.submission_id, pg),
                                      view.page_id && !layout.narrow ? 1 : side,
                                    );
                                  }}
                                >
                                  {label(pg)} · p. {pg.page_no}
                                  <small>{h.excerpt}</small>
                                </button>
                              )
                            );
                          })
                        : files.map((f) => (
                            <React.Fragment key={f.id}>
                              <button
                                className="file"
                                aria-expanded={open === f.id}
                                onClick={() => openFile(f)}
                              >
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
                                      "page row " +
                                      (pg.id === page?.id ? "sel" : "")
                                    }
                                  >
                                    <button
                                      onClick={() => {
                                        go(fresh(sid, pg));
                                        if (layout.narrow) tree(false);
                                      }}
                                      title={
                                        f.file_name + " · " + pg.printed_label
                                      }
                                    >
                                      <img
                                        loading="lazy"
                                        src={base + "/thumb/" + pg.id}
                                      />
                                      <b>{label(pg)}</b>
                                      {complete(pg) && <Check size={12} />}
                                    </button>
                                    <span />
                                    <button
                                      className="openAnother"
                                      title="Open in new file tab"
                                      aria-label={
                                        "Open page " +
                                        pg.page_no +
                                        " in new tab"
                                      }
                                      onClick={() => {
                                        const next = fresh(sid, pg);
                                        docs.duplicate(side, next);
                                        focusFile(next, side);
                                        if (layout.narrow) tree(false);
                                      }}
                                    >
                                      <Plus size={15} />
                                    </button>
                                    <small>p. {pg.page_no}</small>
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
                      onClick={() => {
                        if (layout.narrow) tree(false);
                        go({ ...fresh(sid), kind: "map" });
                      }}
                    >
                      <MapIcon size={16} />
                      Site map <span />
                      <ArrowUpRight size={15} />
                    </button>
                  </aside>
                ),
                comments: (
                  <CommentsPane
                    data={data}
                    userName={userName}
                    pageId={page?.id}
                    sid={sid}
                    item={item}
                    query={commentQuery}
                    change={setCommentQuery}
                    open={(id) =>
                      draft
                        ? fail(
                            "Save or discard your draft before switching issues.",
                          )
                        : pick(id)
                    }
                    add={internal ? () => newComment() : undefined}
                    expand={() => showLog(true)}
                  />
                ),
                issues: (
                  <div className="register">
                    <div className="row">
                      <small>
                        {showIssues.length}{" "}
                        {showIssues.length === 1 ? "issue" : "issues"}
                      </small>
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
                        {Object.entries({
                          ...badge,
                          unmatched: "Unmatched",
                        }).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                      <Icon
                        title="Open comments log"
                        icon={ArrowUpRight}
                        click={() => showLog(true)}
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
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") pick(i.id);
                                }}
                                onClick={() => pick(i.id)}
                              >
                                <td>#{i.number}</td>
                                <td title={i.body}>{i.body}</td>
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
                ),
                details: (
                  <aside className="thread">
                    {draft ? (
                      <div className="scroll detail">{draftForm}</div>
                    ) : (
                      threadView
                    )}
                  </aside>
                ),
                views: (
                  <div className="benchList">
                    {docs.groups.map((group, n) =>
                      n === 1 && !split ? null : (
                        <React.Fragment key={n}>
                          <b>
                            {n >= 2
                              ? "Floating window"
                              : split
                                ? n
                                  ? "Second view"
                                  : "First view"
                                : "Drawings"}
                          </b>
                          {group.items.map((entry, i) => {
                            const page = data.pages.find(
                              (p) => p.id === entry.view.page_id,
                            );
                            return (
                              <button
                                key={entry.key}
                                className={
                                  n === side && i === group.at ? "on" : ""
                                }
                                onClick={() => {
                                  if (group.floating)
                                    floats.open(group.floating);
                                  docs.update(n, (g) => ({ ...g, at: i }));
                                  focusFile(entry.view, n);
                                }}
                              >
                                <FileText size={15} />
                                {page
                                  ? label(page)
                                  : entry.view.kind || "Select a file"}{" "}
                                <small>
                                  {Math.round(entry.view.zoom * 100)}%
                                </small>
                              </button>
                            );
                          })}
                        </React.Fragment>
                      ),
                    )}
                  </div>
                ),
                activity: (
                  <div className="benchList">
                    {data.events
                      .slice()
                      .reverse()
                      .map((e) => (
                        <button key={e.id} onClick={() => pick(e.issue_id)}>
                          <strong>
                            #
                            {
                              data.issues.find((i) => i.id === e.issue_id)
                                ?.number
                            }
                          </strong>
                          <div>
                            {e.display_name} · {e.action}
                            <br />
                            <small>{timestamp(e.recorded_at)}</small>
                          </div>
                        </button>
                      ))}
                    {!data.events.length && <p>No review activity yet.</p>}
                  </div>
                ),
              },
            )}
          </div>,
        )}
        {tabs.slot(
          "log",
          <div {...tabs.pane("log")}>
            <Comments
              {...{
                log,
                add: internal ? () => newComment() : undefined,
                pageId: page?.id,
                submissionId: sid,
                data,
                select: item,
                filter,
                queue,
                pm,
                excel: () => show("Excel exchange"),
                open: (i) => {
                  if (draft) {
                    fail("Save or discard the open draft in Review first.");
                    return;
                  }
                  pick(i.id);
                },
                unmatched,
                userName,
              }}
            />
          </div>,
        )}
      </div>
      {dialog &&
        createPortal(
          <Dialog
            name={dialog}
            close={() => {
              show("");
              fail("");
            }}
          >
            {error && (
              <p role="alert" className="alert">
                {error}
              </p>
            )}
            {dialog === "Page markup" && ink.inventory}
            {dialog === "Export PDF" && ink.exporter}
            {dialog === "Drawing comments" && (
              <div className="drawingThreads">
                <div className="row">
                  <b>
                    {drawing ? drawing.title : label(page) + " · " + sName(sub)}
                  </b>
                  <span />
                  {internal && (
                    <button
                      className="primary"
                      onClick={() => newComment(drawing)}
                    >
                      <Plus size={15} />
                      New comment
                    </button>
                  )}
                </div>
                {(() => {
                  const ids = drawing
                    ? designThreads.get(drawing.id)
                    : sheetThreads(view);
                  if (!ids?.size)
                    return <p>No comments on this drawing yet.</p>;
                  return data.issues
                    .filter((i) => ids.has(i.id))
                    .reverse()
                    .map((i) => (
                      <button
                        className="drawingThread"
                        key={i.id}
                        onClick={() =>
                          pickDrawing(
                            i.id,
                            data.anchors.find(
                              (a) =>
                                a.issue_id === i.id &&
                                a.page_id === page?.id &&
                                a.submission_id === sid,
                            ),
                          )
                        }
                      >
                        <div className="row">
                          #{i.number}
                          <span />
                          <small className={"badge " + i.status}>
                            {badge[i.status]}
                          </small>
                        </div>
                        <p>{i.body}</p>
                        <small>
                          {userName(i.author_id)} · {timestamp(i.created_at)}
                        </small>
                      </button>
                    ));
                })()}
              </div>
            )}
            {dialog === "New comment" && (
              <NewComment
                drawing={drawing}
                page={page}
                submission={sid}
                members={data.members}
                saving={saving}
                submit={(d) =>
                  run(d, (r, updated) => {
                    queue("all");
                    pickDrawing(
                      r.issue_id,
                      updated.anchors.find((a) => a.issue_id === r.issue_id),
                    );
                  })
                }
              />
            )}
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
                  <div className="fileLine row" key={f.id}>
                    <FileText size={17} />
                    <div>
                      <strong>{f.slot}</strong>
                      <small>{f.file_name}</small>
                    </div>
                    <span />
                    <small className={"badge " + f.processing}>
                      {f.processing}
                    </small>
                  </div>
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
                  <div key={m.id} className="member">
                    <div className="row">
                      <div className="person">
                        <i>{initials(m.display_name)}</i>
                        <div>
                          {m.display_name}
                          <small>{roles[m.role]}</small>
                        </div>
                      </div>
                      <span />
                      {m.id !== me.id && (
                        <button
                          aria-label={"Remove " + m.display_name}
                          onClick={() =>
                            run({ action: "remove", member: m.id })
                          }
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
                  <select name="role" aria-label="Project role">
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
                <div className="metrics">
                  {[
                    ["Issues", data.issues.length],
                    [
                      "Verified",
                      data.issues.filter((i) => i.closure_basis === "verified")
                        .length,
                    ],
                    ["My reviews", data.completed.length],
                  ].map(([k, n]) => (
                    <div key={k}>
                      <small>{k}</small>
                      <strong>{n}</strong>
                    </div>
                  ))}
                </div>
                <h3>Review time</h3>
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
                    <input
                      required
                      name="note"
                      placeholder="Correction reason"
                    />
                    <button className="outline">Record correction</button>
                  </Form>
                )}
                {pm && (
                  <>
                    <hr />
                    <h3>Sign-offs and project history</h3>
                    {data.history.map((h, j) => (
                      <details className="auditEntry" key={j}>
                        <summary>
                          {timestamp(h.recorded_at)} · {h.display_name} ·{" "}
                          {h.action}
                        </summary>
                        <dl>
                          {Object.entries(h.changes)
                            .filter(
                              ([k]) =>
                                !["actor", "request_id", "project_id"].includes(
                                  k,
                                ),
                            )
                            .map(([k, v]) => (
                              <React.Fragment key={k}>
                                <dt>{k.replaceAll("_", " ")}</dt>
                                <dd>
                                  {typeof v === "object"
                                    ? JSON.stringify(v, null, 2)
                                    : String(v)}
                                </dd>
                              </React.Fragment>
                            ))}
                        </dl>
                      </details>
                    ))}
                  </>
                )}
              </>
            )}
            {dialog === "Excel exchange" && (
              <Suspense fallback={<p role="status">Loading workbook tools…</p>}>
                <Exchange {...{ root, sid, read }} />
              </Suspense>
            )}
          </Dialog>,
          dialogWindow &&
            !dialogWindow.closed &&
            [...floats.windows.values()].includes(dialogWindow)
            ? dialogWindow.document.body
            : document.body,
        )}
      {!dialog && error && (
        <button onClick={() => fail("")} className="warning">
          {error} ×
        </button>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
