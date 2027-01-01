import { useState, useEffect, useRef } from "react";
import {
  PencilLine,
  PenTool,
  Highlighter,
  Square,
  Circle,
  Minus,
  MoveUpRight,
  MessageSquareText,
  Type,
  Ruler,
  Cloud,
  Workflow,
  Component,
  Undo2,
  Redo2,
  X,
  Trash2,
  Download,
  RefreshCw,
} from "lucide-react";
import { api, uid, type Workspace, type View } from "./types";
import { library } from "./drawing";
import type { Stroke, Ink } from "./Ink";
import "./markup.css";

const tools = [
  ["pen", "Freehand", PencilLine],
  ["highlight", "Highlight", Highlighter],
  ["label", "Text note", Type],
  ["callout", "Callout", MessageSquareText],
  ["line", "Line", Minus],
  ["leader", "Arrow", MoveUpRight],
  ["rectangle", "Rectangle", Square],
  ["ellipse", "Ellipse", Circle],
  ["cloud", "Revision cloud", Cloud],
  ["dimension", "Dimension", Ruler],
  ["symbol", "Symbol", Component],
  ["cad", "CAD drawing", Workflow],
] as const;
type Template = Omit<Ink, "points" | "rotation">;
const key = (v?: View) => (v?.page_id ? v.submission_id + "/" + v.file_id : "");
export function useMarkup({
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
}) {
  const view: View | undefined = views[side];
  const enabled = w && w.role !== "eor";
  const write = w?.role === "pm" || w?.role === "reviewer";
  const [opened, toggle] = useState(false),
    [toolsReady, refresh] = useState(0);
  const [list, set] = useState<Record<string, Stroke[]>>({});
  const [pending, count] = useState(0),
    [undoStack, restore] = useState<Stroke[]>([]);
  const [color, paint] = useState("#cf3129"),
    [size, width] = useState(3),
    [text, type] = useState(""),
    [symbol, choose] = useState("breaker");
  const [sheets, load] = useState<
      { id: string; title: string; version: number }[]
    >([]),
    [drawing, pick] = useState("");
  const [fault, warn] = useState(""),
    [retry, keep] = useState<any[]>([]);
  const [exporting, busy] = useState(false);
  const epoch = useRef(0);
  const a = key(views[0]),
    b = split ? key(views[1]) : "",
    file = key(view);
  useEffect(() => {
    if (!enabled) return;
    const ticket = epoch.current;
    let live = true;
    for (const id of new Set([a, b].filter(Boolean))) {
      api(root + "/markup/" + id)
        .then((items) => {
          if (live && epoch.current === ticket)
            set((old) => ({ ...old, [id]: items }));
        })
        .catch((e) => {
          if (live) fail(e.message);
        });
    }
    return () => {
      live = false;
    };
  }, [a, b, root, enabled, toolsReady, markRevision]);
  useEffect(() => {
    if (!opened || !write) return;
    api(root + "/designs")
      .then(load)
      .catch((e) => fail(e.message));
  }, [opened, root, write, toolsReady, tool === "ink:cad"]);
  useEffect(() => {
    if (!pending && !retry.length && !exporting) return;
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [pending, retry, exporting]);
  const sheet = sheets.find((s) => s.id === drawing);
  const kind = tool.startsWith("ink:") ? tool.slice(4) : "";
  const template: Template | undefined =
    write && kind && opened
      ? {
          kind,
          color,
          size,
          text: ["label", "dimension", "callout"].includes(kind) ? text : "",
          symbol: kind === "symbol" ? symbol : "",
          ...(kind === "cad" && sheet
            ? { design_id: sheet.id, design_version: sheet.version }
            : {}),
        }
      : undefined;
  const problem =
    template &&
    (["label", "callout", "dimension"].includes(kind) && !text.trim()
      ? "Enter text before drawing"
      : kind === "cad" && !sheet
        ? "Choose a saved drawing first"
        : "");
  const pageMarks = (list[file] || []).filter(
    (m) => m.page_id === view?.page_id,
  );
  const canRemove = (m: Stroke) => me.id === m.author_id || w?.role === "pm";
  async function add(v: View, geometry: Ink, id = uid()) {
    if (
      ["label", "dimension", "callout"].includes(geometry.kind) &&
      !geometry.text.trim()
    ) {
      warn("Enter text before drawing");
      return;
    }
    if (geometry.kind === "cad" && !geometry.design_id) {
      warn("Choose a saved drawing first");
      return;
    }
    const [start, end] = geometry.points;
    if (
      ["cad", "cloud", "ellipse", "rectangle"].includes(geometry.kind) &&
      (!end || start[0] === end[0] || start[1] === end[1])
    ) {
      warn("Drag a box with both width and height");
      return;
    }
    const file = key(v);
    if (!write || !file) return;
    warn("");
    count((n) => n + 1);
    try {
      const saved = await api("command", {
        action: "markup",
        project_id: pid,
        request_id: id,
        submission_id: v.submission_id,
        file_id: v.file_id,
        page_id: v.page_id,
        geometry,
      });
      epoch.current++;
      set((old) => ({
        ...old,
        [file]: [
          ...(old[file] || []).filter((x) => x.id !== saved.id),
          { ...saved, display_name: me.display_name },
        ],
      }));
      restore([]);
      keep((old) => old.filter((x) => x.id !== id));
    } catch (e: any) {
      warn(e.message);
      keep((old) => [...old.filter((x) => x.id !== id), { id, v, geometry }]);
    } finally {
      count((n) => n - 1);
    }
  }
  async function remove(m: Stroke | undefined, removed = true) {
    if (!m || pending) return;
    warn("");
    count((n) => n + 1);
    try {
      const saved = await api("command", {
        action: "markup_visibility",
        project_id: pid,
        request_id: uid(),
        id: m.id,
        removed,
        version: m.version,
      });
      const next = { ...m, version: saved.version };
      epoch.current++;
      set((old) => ({
        ...old,
        [file]: removed
          ? old[file].filter((x) => x.id !== m.id)
          : [...old[file], next],
      }));
      restore((old) =>
        removed
          ? [...old, { ...next, submission_id: view?.submission_id }]
          : old.filter((x) => x.id !== m.id),
      );
    } catch (e: any) {
      warn(e.message);
    } finally {
      count((n) => n - 1);
    }
  }
  const latest = pageMarks.findLast((m) => m.author_id === me.id);
  const redo = undoStack.findLast(
    (m) =>
      m.page_id === view?.page_id && m.submission_id === view?.submission_id,
  );
  function close() {
    toggle(false);
    if (kind) use("pan");
    warn("");
  }
  function chooseTool(id: string) {
    use("ink:" + id);
    hide(false);
    warn("");
    if (id === "highlight" && color === "#cf3129") paint("#f2be0b");
    if (id !== "highlight" && color === "#f2be0b") paint("#cf3129");
  }
  const status = retry.length
    ? "Unsaved"
    : pending
      ? "Saving…"
      : list[file]
        ? "Saved"
        : "Loading…";
  const buttons = enabled && (
    <>
      {write && (
        <button
          aria-label="Markup tools"
          title="Markup tools"
          className={"inkToggle " + (opened ? "on" : "")}
          disabled={!file}
          onClick={() => {
            if (opened) close();
            else {
              toggle(true);
              refresh((x) => x + 1);
              chooseTool("pen");
            }
          }}
        >
          <PenTool size={16} />
          <span>Markup</span>
        </button>
      )}
      <button
        aria-label="Export PDF"
        title="Export PDF"
        disabled={!file || !!pending || !!retry.length}
        onClick={() => {
          warn("");
          show("Export PDF");
        }}
      >
        <Download size={17} />
      </button>
    </>
  );
  const panel = opened && write && file && (
    <div className="inkPanel">
      <div className="inkRow">
        <div className="inkScroll">
          {tools.map(([id, name, Icon]) => (
            <button
              key={id}
              aria-label={"Markup " + name}
              title={name}
              aria-pressed={kind === id}
              onClick={() => chooseTool(id)}
            >
              <Icon size={16} />
              <span>{name}</span>
            </button>
          ))}
        </div>
        <button
          title="Close markup tools"
          aria-label="Close markup tools"
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>
      <div className="inkRow controls">
        <input
          type="color"
          aria-label="Markup color"
          value={color}
          onChange={(e) => paint(e.target.value)}
        />
        <select
          aria-label="Stroke width"
          value={size}
          onChange={(e) => width(Number(e.target.value))}
        >
          {[1, 2, 3, 4, 6, 9].map((n) => (
            <option key={n} value={n}>
              {n} pt
            </option>
          ))}
        </select>
        {["label", "dimension", "callout"].includes(kind) && (
          <input
            maxLength={180}
            aria-label="Annotation text"
            placeholder={
              kind === "dimension" ? "Dimension and units" : "Enter text"
            }
            value={text}
            onChange={(e) => {
              type(e.target.value);
              warn("");
            }}
          />
        )}
        {kind === "symbol" && (
          <select
            aria-label="CAD symbol"
            value={symbol}
            onChange={(e) => choose(e.target.value)}
          >
            {[...new Set(library.map((x) => x.group))].map((group) => (
              <optgroup key={group} label={group}>
                {library
                  .filter((x) => x.group === group)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        )}
        {kind === "cad" && (
          <select
            aria-label="Saved CAD drawing"
            value={drawing}
            onChange={(e) => {
              pick(e.target.value);
              warn("");
            }}
          >
            <option value="">
              {sheets.length
                ? "Select a drawing"
                : "Save a sheet in Design first"}
            </option>
            {sheets.map((s) => (
              <option value={s.id} key={s.id}>
                {s.title} · v{s.version}
              </option>
            ))}
          </select>
        )}
        <small>
          {hidden
            ? "Markups hidden"
            : problem ||
              {
                pen: "Draw on the page",
                label: "Click to place",
                symbol: "Click to place",
                callout: "Drag from target to text",
                cad: "Drag to fit a copy",
              }[kind] ||
              (kind ? "Drag on the page" : "Choose a tool")}
        </small>
        <span />
        <button
          title="Undo annotation"
          aria-label="Undo annotation"
          disabled={!latest || !!pending}
          onClick={() => remove(latest)}
        >
          <Undo2 size={16} />
        </button>
        <button
          title="Redo annotation"
          aria-label="Redo annotation"
          disabled={!redo || !!pending}
          onClick={() => remove(redo, false)}
        >
          <Redo2 size={16} />
        </button>
        <button
          title="Refresh markups"
          aria-label="Refresh markups"
          onClick={() => refresh((x) => x + 1)}
        >
          <RefreshCw size={15} />
        </button>
        <button onClick={() => show("Page markup")}>
          Marks ({pageMarks.length})
        </button>
        <small>{status}</small>
      </div>
      {fault && (
        <small className="alert" role="alert">
          {fault}
        </small>
      )}
    </div>
  );
  const failed = !!retry.length && (
    <div className="inkFailed" role="alert">
      {retry.length} unsaved · {fault}{" "}
      <button
        disabled={!!pending}
        onClick={() => retry.forEach((r) => add(r.v, r.geometry, r.id))}
      >
        Retry
      </button>
      <button
        disabled={!!pending}
        onClick={() => {
          keep([]);
          warn("");
        }}
      >
        Discard unsaved
      </button>
    </div>
  );
  const inventory = (
    <div className="stack">
      {pageMarks.map((m) => (
        <div key={m.id} className="row">
          <b style={{ color: m.geometry.color }}>
            {tools.find((t) => t[0] === m.geometry.kind)?.[1]}
          </b>
          <div>
            {m.geometry.text || m.geometry.sheet?.title || m.geometry.symbol}
            <small> · {m.display_name}</small>
          </div>
          <span />
          {canRemove(m) && (
            <button
              title="Remove annotation"
              aria-label="Remove annotation"
              disabled={!!pending}
              onClick={() => remove(m)}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      ))}
      {!pageMarks.length && <p>No annotations on this page.</p>}
      {fault && <small className="alert">{fault}</small>}
    </div>
  );
  async function download(mode: string, pins: boolean) {
    if (!view || exporting) return;
    const f = (w as Workspace).files.find((f) => f.id === view.file_id)!;
    busy(true);
    warn("");
    try {
      const res = await fetch("/api/" + root + "/file/" + view.file_id);
      if (!res.ok) throw Error("Could not open this PDF");
      let blob: Blob;
      if (mode === "original") blob = await res.blob();
      else {
        const { annotated } = await import("./annotated");
        const latest: Stroke[] = await api(root + "/markup/" + file);
        blob = await annotated(
          await res.arrayBuffer(),
          w,
          view,
          latest,
          mode === "page",
          pins,
        );
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
        mode === "original"
          ? f.file_name
          : f.file_name.replace(/\.pdf$/i, "") +
            (mode === "page" ? "-sheet" : "") +
            "-annotated.pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      show("");
    } catch (e: any) {
      warn(e.message);
    } finally {
      busy(false);
    }
  }
  const exporter = (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        download(String(d.get("mode")), d.has("pins"));
      }}
    >
      <b>{w?.files.find((f) => f.id === view?.file_id)?.file_name}</b>
      <select name="mode" aria-label="PDF contents">
        <option value="all">Entire PDF with markup</option>
        <option value="page">Current page with markup</option>
        <option value="original">Original file, unchanged</option>
      </select>
      <label>
        <input type="checkbox" name="pins" defaultChecked />
        Include numbered issued locations on marked copies
      </label>
      <small>
        Annotated copies include saved team markup for this submission. Check
        before sharing. Signatures on the original do not certify the copy.
      </small>
      {fault && (
        <p role="alert" className="alert">
          {fault}
        </p>
      )}
      <button className="primary" disabled={exporting}>
        {exporting ? "Preparing PDF…" : "Download PDF"}
      </button>
    </form>
  );
  return {
    buttons,
    panel,
    inventory,
    exporter,
    failed,
    template,
    add,
    undo: () => remove(latest),
    redo: () => remove(redo, false),
    marks: (v: View) =>
      hidden || !enabled
        ? []
        : (list[key(v)] || []).filter((m) => m.page_id === v.page_id),
  };
}
