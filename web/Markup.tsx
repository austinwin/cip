import { useState, useEffect, useRef } from "react";
import {
  MousePointer2,
  RotateCw,
  Check,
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
  rotation,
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
  const [edit, setEdit] = useState<{ original: Stroke; v: View; draft: Ink }>();
  const [revert, setRevert] = useState<{
    original: Stroke;
    v: View;
    draft: Ink;
  }>();
  const dirty = !!edit && edit.original.geometry !== edit.draft;
  const epoch = useRef(0);
  const targets = [
      ...new Set(
        views
          .filter((_, i) => i !== 1 || split)
          .map(key)
          .filter(Boolean),
      ),
    ].join(","),
    file = key(view);
  useEffect(() => {
    if (!enabled) return;
    const ticket = epoch.current;
    let live = true;
    for (const id of targets.split(",").filter(Boolean)) {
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
  }, [targets, root, enabled, toolsReady, markRevision]);
  useEffect(() => {
    if (!opened || !write) return;
    api(root + "/designs")
      .then(load)
      .catch((e) => fail(e.message));
  }, [opened, root, write, toolsReady, tool === "ink:cad"]);
  useEffect(() => {
    if (!pending && !retry.length && !exporting && !dirty) return;
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [pending, retry, exporting, dirty]);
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
  function select(m: Stroke, v: View) {
    if (!write || !canRemove(m) || pending) return;
    if (edit?.original.id !== m.id) {
      if (dirty) {
        warn("Apply or cancel the current edit first");
        return;
      }
      setEdit({ original: m, draft: m.geometry, v });
    }
    toggle(true);
    use("edit");
    show("");
    hide(false);
    warn("");
  }
  function patch(delta: Partial<Ink>) {
    setEdit((old) => old && { ...old, draft: { ...old.draft, ...delta } });
  }
  async function apply(change = edit) {
    if (!change || pending) return;
    if (
      ["label", "dimension", "callout"].includes(change.draft.kind) &&
      !change.draft.text.trim()
    ) {
      warn("Enter text before applying the edit.");
      return;
    }
    const {
        original: m,
        v,
        draft: { sheet, ...geometry },
      } = change,
      f = key(v);
    count((n) => n + 1);
    warn("");
    try {
      const saved = await api("command", {
        action: "markup_edit",
        request_id: uid(),
        project_id: pid,
        submission_id: v.submission_id,
        file_id: v.file_id,
        page_id: v.page_id,
        id: m.id,
        version: m.version,
        geometry,
      });
      const next = { ...m, ...saved };
      epoch.current++;
      set((old) => ({
        ...old,
        [f]: (old[f] || []).map((x) => (x.id === m.id ? next : x)),
      }));
      setRevert({ original: next, v, draft: m.geometry });
      setEdit(undefined);
      refresh((n) => n + 1);
    } catch (e: any) {
      warn(e.message);
    } finally {
      count((n) => n - 1);
    }
  }
  const editor = (v: View) =>
    !write || hidden
      ? undefined
      : {
          current:
            edit?.v.page_id === v.page_id && key(v) === key(edit?.v)
              ? edit
              : undefined,
          select: (m: Stroke) => select(m, v),
          allowed: (m: Stroke) =>
            canRemove(m) && !pending && (!dirty || edit?.original.id === m.id),
          patch,
        };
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
  const [deletions, setDeletions] = useState<Stroke[]>([]);
  const canDelete = !!(
    edit &&
    write &&
    !hidden &&
    tool === "edit" &&
    edit.v.page_id === view?.page_id &&
    key(edit.v) === file &&
    canRemove(edit.original)
  );
  async function remove(m: Stroke | undefined, removed = true, direct = false) {
    if (
      !m ||
      pending ||
      (dirty && !direct) ||
      !write ||
      !canRemove(m) ||
      m.page_id !== view?.page_id
    )
      return;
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
      if (edit?.original.id === m.id) setEdit(undefined);
      epoch.current++;
      set((old) => ({
        ...old,
        [file]: removed
          ? old[file].filter((x) => x.id !== m.id)
          : [...old[file], next],
      }));
      const stack = direct ? setDeletions : restore;
      stack((old) =>
        removed
          ? [...old.slice(-19), { ...next, submission_id: view?.submission_id }]
          : old.filter((x) => x.id !== m.id),
      );
    } catch (e: any) {
      warn(e.message);
    } finally {
      count((n) => n - 1);
    }
  }
  const deleted = deletions.findLast(
    (m) =>
      m.page_id === view?.page_id && m.submission_id === view?.submission_id,
  );
  const deleteSelected = () => {
    if (canDelete) void remove(edit!.original, true, true);
  };
  const undoDelete = () => remove(deleted, false, true);
  const latest = pageMarks.findLast((m) => m.author_id === me.id);
  const redo = undoStack.findLast(
    (m) =>
      m.page_id === view?.page_id && m.submission_id === view?.submission_id,
  );
  function close() {
    if (dirty) {
      warn("Apply or cancel the current edit first");
      return;
    }
    setEdit(undefined);
    if (tool === "edit") use("pan");
    toggle(false);
    if (kind) use("pan");
    warn("");
  }
  function startEdit() {
    if (!write || !file) return;
    use("edit");
    hide(false);
    toggle(true);
    warn("");
  }
  function chooseTool(id: string) {
    if (dirty) {
      warn("Apply or cancel the current edit first");
      return;
    }
    setEdit(undefined);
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
          disabled={!file && !edit}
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
        disabled={!file || !!pending || !!retry.length || dirty}
        onClick={() => {
          warn("");
          show("Export PDF");
        }}
      >
        <Download size={17} />
      </button>
    </>
  );
  const panel = opened && write && (file || edit) && (
    <div className="inkPanel">
      <div className="inkRow">
        <div className="inkScroll">
          <button
            title="Select and edit a saved annotation"
            aria-label="Edit markup"
            aria-pressed={tool === "edit"}
            onClick={() => {
              use("edit");
              hide(false);
              warn("");
            }}
          >
            <MousePointer2 size={16} />
            <span>Edit</span>
          </button>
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
      {edit ? (
        <fieldset className="inkRow controls editRow" disabled={!!pending}>
          <b>{tools.find((t) => t[0] === edit.draft.kind)?.[1]}</b>
          {edit.v.page_id !== view?.page_id && (
            <small role="status">Editing a mark on another page</small>
          )}
          <input
            aria-label="Edit color"
            title="Annotation color"
            type="color"
            value={edit.draft.color}
            onChange={(e) => patch({ color: e.target.value })}
          />
          <select
            aria-label="Edit width"
            title="Stroke or type size"
            value={edit.draft.size}
            onChange={(e) => patch({ size: Number(e.target.value) })}
          >
            {[...new Set([1, 2, 3, 4, 6, 9, 12, 18, edit.draft.size])].map(
              (n) => (
                <option value={n} key={n}>
                  {n} pt
                </option>
              ),
            )}
          </select>
          {["callout", "label", "dimension"].includes(edit.draft.kind) && (
            <input
              aria-label="Edit text"
              maxLength={180}
              value={edit.draft.text}
              onChange={(e) => patch({ text: e.target.value })}
            />
          )}
          {edit.draft.kind === "symbol" && (
            <select
              aria-label="Edit symbol"
              value={edit.draft.symbol}
              onChange={(e) => patch({ symbol: e.target.value })}
            >
              {library.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          {["label", "symbol", "cad", "callout", "dimension"].includes(
            edit.draft.kind,
          ) && (
            <button
              title="Rotate annotation"
              aria-label="Rotate annotation"
              onClick={() =>
                patch({ rotation: (edit.draft.rotation + 90) % 360 })
              }
            >
              <RotateCw size={15} />
            </button>
          )}
          <small>
            {edit.draft.points.length > 1
              ? "Drag to move · Pull a handle to resize"
              : "Drag to move · Set size in points"}
          </small>
          <span />
          <button
            type="button"
            title="Delete selected annotation · Delete or Backspace"
            aria-label="Delete selected annotation"
            className="deleteMark"
            disabled={!canDelete}
            onClick={deleteSelected}
          >
            <Trash2 size={15} />
            Delete
          </button>
          <button
            title="Cancel edit"
            onClick={() => {
              setEdit(undefined);
              warn("");
            }}
          >
            Cancel
          </button>
          <button
            className="primary"
            title="Apply edit"
            disabled={!dirty}
            onClick={() => apply()}
          >
            <Check size={14} />
            Apply edit
          </button>
        </fieldset>
      ) : (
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
              : tool === "edit"
                ? "Select a mark on the page or in Marks"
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
            disabled={!!pending || (tool === "edit" ? !deleted : !latest)}
            onClick={() => (tool === "edit" ? undoDelete() : remove(latest))}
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
          {revert &&
            pageMarks.some(
              (m) =>
                m.id === revert.original.id &&
                m.version === revert.original.version,
            ) && (
              <button
                title="Revert last edit"
                disabled={!!pending}
                onClick={() => apply(revert)}
              >
                Revert edit
              </button>
            )}
          {deleted && (
            <div role="status" className="restoreMark">
              Annotation deleted
              <button
                disabled={!!pending}
                title="Undo deletion · Ctrl or ⌘ Z"
                aria-label="Undo deletion"
                onClick={undoDelete}
              >
                <Undo2 size={14} />
                Undo
              </button>
            </div>
          )}
          <small>{status}</small>
        </div>
      )}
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
          {write && canRemove(m) && (
            <button
              title="Edit annotation"
              aria-label="Edit annotation"
              onClick={() => select(m, view!)}
            >
              <PencilLine size={15} />
            </button>
          )}
          {canRemove(m) && (
            <button
              title="Remove annotation"
              aria-label="Remove annotation"
              disabled={!!pending}
              onClick={() => remove(m, true, true)}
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
  async function download(mode: string, pins: boolean, orient: boolean) {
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
          orient ? rotation : undefined,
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
        download(String(d.get("mode")), d.has("pins"), d.has("orient"));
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
      <label>
        <input type="checkbox" name="orient" />
        Apply my saved page rotations to marked copies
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
    startEdit,
    editor,
    editing: !!edit,
    deleteSelected,
    canDelete,
    undoDelete,
    canUndoDelete: !!deleted && tool === "edit" && opened && !edit,
    cancelEdit: () => {
      setEdit(undefined);
      warn("");
    },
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
