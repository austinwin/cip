import { useState, useRef, useEffect, type PointerEvent } from "react";
import {
  MousePointer2,
  MessageSquareText,
  Hand,
  Spline,
  Minus,
  Square,
  Circle,
  Type,
  Ruler,
  RotateCw,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  Plus,
  PanelLeft,
  PanelRight,
  Maximize,
  Grid2X2,
  Magnet,
  Search,
  Save,
  Printer,
  Download,
  FilePlus2,
  FileStack,
  Eye,
  EyeOff,
  X,
  ChevronDown,
  FolderOpen,
  FilePenLine,
  Workflow,
  Check,
} from "lucide-react";
import { api, uid } from "./types";
import { useLayout } from "./Layout";
import {
  type Entity,
  type Layer,
  type Kind,
  type Sheet,
  type Link,
  type Point,
  library,
  Glyph,
  Shape,
  blank,
  sample,
  controlStudy,
  schedule,
  inks,
  connected,
  ports,
  end,
  distance,
} from "./drawing";
import "./design.css";
import { drawingDxf } from "./dxf";

type Tool = Kind | "select" | "pan";
type Pin = Point & { link?: Link };
type Camera = { x: number; y: number; w: number; h: number };
const home = { x: -20, y: -20, w: 1440, h: 800 };
const tools = [
  ["select", "Select", MousePointer2],
  ["pan", "Pan", Hand],
  ["wire", "Wire", Spline],
  ["line", "Line", Minus],
  ["box", "Rectangle", Square],
  ["circle", "Circle", Circle],
  ["dimension", "Dimension", Ruler],
  ["text", "Text", Type],
] as const;
const layers = Object.keys(inks) as Layer[];
const groups = Array.from(new Set(library.map((d) => d.group)));
const translate = (e: Entity, x: number, y: number): Entity => ({
  ...e,
  x: e.x + x,
  y: e.y + y,
  x2: e.x2 == null ? undefined : e.x2 + x,
  y2: e.y2 == null ? undefined : e.y2 + y,
});
const hint = {
  select: "Select an object or drag to move it",
  pan: "Drag to pan",
  wire: "Choose a terminal or a start point",
  line: "Choose the first point",
  box: "Choose the first corner",
  dimension: "Choose the first reference",
  circle: "Choose a center point",
  text: "Click to place a label",
  symbol: "Click to place the component",
};
export default function Design({
  root,
  userId,
  project,
  active,
  dual,
  comment,
  requested,
  discussions,
  showDrawing,
}: {
  root: string;
  userId: string;
  project: string;
  active: boolean;
  dual: boolean;
  comment: (s: Sheet) => void;
  discussions: Map<string, Set<string>>;
  showDrawing: (s: Sheet) => void;
  requested?: { id: string };
}) {
  const endpoint = root + "/designs",
    key = endpoint + ":" + userId;
  const layout = useLayout("design-layout:" + key, true, dual);
  const { right, left, thread, tree } = layout;
  const [sheet, setSheet] = useState<Sheet>(blank);
  const [list, setList] = useState<Pick<Sheet, "title" | "id" | "version">[]>(
    [],
  );
  const [ready, start] = useState(false),
    [pending, busy] = useState(false),
    [dirty, mark] = useState(false),
    [error, fail] = useState("");
  const [tool, change] = useState<Tool>("select"),
    [symbol, choose] = useState(""),
    [layer, paint] = useState<Layer>("Power");
  const [hidden, hide] = useState<Layer[]>([]),
    [grid, showGrid] = useState(true),
    [snap, snapping] = useState(true);
  const [camera, view] = useState(home),
    [cursor, point] = useState<Pin>(),
    [first, begin] = useState<Pin>(),
    [query, find] = useState("");
  const [selection, pick] = useState(""),
    [move, preview] = useState<Entity>();
  const svg = useRef<SVGSVGElement>(null),
    label = useRef<HTMLInputElement>(null);
  const pressed = useRef<Point | null>(null);
  const drag = useRef<{
    at: Point;
    camera: Camera;
    entity?: Entity;
    handle?: 1 | 2;
  } | null>(null);
  const undo = useRef<Entity[][]>([]),
    redo = useRef<Entity[][]>([]);
  const scale = home.w / camera.w;
  const selected = sheet.entities.find((e) => e.id === selection);
  const render = move
    ? connected(sheet.entities.map((e) => (e.id === move.id ? move : e)))
    : sheet.entities;
  const visible = render.filter((e) => !hidden.includes(e.layer));
  function switchTool(t: Tool) {
    if (t !== "select" && hidden.includes(layer))
      hide(hidden.filter((h) => h !== layer));
    change(t);
    begin(undefined);
    pick("");
    preview(undefined);
    drag.current = null;
    if (layout.narrow) {
      tree(false);
      thread(false);
    }
  }
  function open(s: Sheet, edited = false) {
    setSheet(s);
    mark(edited);
    undo.current = [];
    redo.current = [];
    switchTool("select");
    view(home);
    hide([]);
    fail("");
  }
  useEffect(() => {
    let active = true;
    async function init() {
      const sheets = await api(endpoint);
      const local = sessionStorage.getItem(key);
      const choice = local
        ? JSON.parse(local)
        : sheets.length
          ? await api(endpoint + "/" + sheets[0].id)
          : blank();
      if (active) {
        setList(sheets);
        open(choice, !!local);
        start(true);
      }
    }
    init().catch((e) => {
      if (active) fail(e.message);
    });
    return () => {
      active = false;
    };
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    try {
      if (dirty) sessionStorage.setItem(key, JSON.stringify(sheet));
      else sessionStorage.removeItem(key);
    } catch {
      fail(
        "Browser draft storage unavailable. Save your drawing to the project.",
      );
    }
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sheet, dirty, ready]);
  function edit(d: Partial<Sheet>) {
    setSheet({ ...sheet, ...d });
    mark(true);
  }
  function commit(entities: Entity[]) {
    undo.current = [...undo.current.slice(-69), sheet.entities];
    redo.current = [];
    edit({ entities: connected(entities) });
  }
  function replace(e: Entity) {
    commit(sheet.entities.map((o) => (o.id === e.id ? e : o)));
  }
  function history(back: boolean) {
    const [from, to] = back ? [undo, redo] : [redo, undo];
    const entities = from.current.pop();
    if (entities) {
      to.current.push(sheet.entities);
      edit({ entities });
      switchTool("select");
    }
  }
  function remove() {
    if (selected) {
      commit(sheet.entities.filter((e) => e.id !== selection));
      pick("");
    }
  }
  function duplicate() {
    if (!selected) return;
    const e = {
      ...translate(selected, 30, 30),
      id: uid(),
      a: undefined,
      b: undefined,
    };
    commit([...sheet.entities, e]);
    pick(e.id);
  }
  async function save(copy = false) {
    if (pending || !sheet.title.trim()) return;
    busy(true);
    fail("");
    const target = copy
      ? {
          ...sheet,
          title: sheet.title.slice(0, 87) + " · Copy",
          id: uid(),
          version: 0,
        }
      : sheet;
    try {
      const { version } = await api(endpoint, target);
      const saved = { ...target, version };
      setSheet(saved);
      mark(false);
      sessionStorage.removeItem(key);
      setList([
        { id: saved.id, title: saved.title, version },
        ...list.filter((x) => x.id !== saved.id),
      ]);
    } catch (e: any) {
      fail(e.message);
    } finally {
      busy(false);
    }
  }
  async function load(choice: string) {
    if (pending || !choice) return;
    if (dirty && !confirm("Discard the unsaved drawing changes and continue?"))
      return;
    busy(true);
    try {
      open(
        choice === "new"
          ? blank()
          : choice === "control"
            ? controlStudy()
            : choice === "example"
              ? sample()
              : await api(endpoint + "/" + choice),
        choice === "example" || choice === "control",
      );
    } catch (e: any) {
      fail(e.message);
    } finally {
      busy(false);
    }
  }
  const handled = useRef<typeof requested>(undefined);
  useEffect(() => {
    if (!requested || !ready || pending || requested === handled.current)
      return;
    handled.current = requested;
    if (sheet.id !== requested.id) load(requested.id);
  }, [requested, ready, pending]);
  function zoom(
    factor: number,
    at = { x: camera.x + camera.w / 2, y: camera.y + camera.h / 2 },
  ) {
    const f = Math.min(12 / scale, Math.max(0.25 / scale, factor));
    view({
      x: at.x - (at.x - camera.x) / f,
      y: at.y - (at.y - camera.y) / f,
      w: camera.w / f,
      h: camera.h / f,
    });
  }
  const world = (e: { clientX: number; clientY: number }) =>
    new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.current!.getScreenCTM()!.inverse(),
    );
  function locate(e: PointerEvent, terminal = false): Pin {
    const p = world(e);
    if (terminal && !e.altKey) {
      let best: Pin | undefined,
        min = Math.min(24, 12 / svg.current!.getScreenCTM()!.a);
      for (const o of visible)
        if (o.kind === "symbol")
          for (const port of ports(o)) {
            const d = distance(p, port);
            if (d < min) {
              min = d;
              best = port;
            }
          }
      if (best) return best;
    }
    if (first && e.shiftKey && (tool === "line" || tool === "dimension")) {
      if (Math.abs(p.x - first.x) > Math.abs(p.y - first.y)) p.y = first.y;
      else p.x = first.x;
    }
    const step = snap && !e.altKey ? 10 : 1;
    return {
      x: Math.round(p.x / step) * step,
      y: Math.round(p.y / step) * step,
    };
  }
  function make(t: Kind, p: Pin, q?: Pin): Entity {
    return {
      id: "preview",
      kind: t,
      x: p.x,
      y: p.y,
      x2: q?.x,
      y2: q?.y,
      a: t === "wire" ? p.link : undefined,
      b: t === "wire" ? q?.link : undefined,
      rotation: 0,
      layer,
      symbol: t === "symbol" ? symbol : undefined,
      label: t === "text" ? "Label" : "",
    };
  }
  function select(id: string) {
    pick(id);
    if (id && !layout.narrow && !right) thread(true);
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (pending || e.button === 2) return;
    if (e.button === 1) e.preventDefault();
    const target = e.target as Element;
    const id = target.closest("[data-id]")?.getAttribute("data-id") || "";
    const handle = Number(target.getAttribute("data-end")) as 1 | 2 | undefined;
    const obj = render.find((o) => o.id === id);
    const p = locate(e, tool === "wire" || (!!handle && obj?.kind === "wire"));
    if (tool === "pan" || e.button === 1 || tool === "select") {
      e.currentTarget.setPointerCapture(e.pointerId);
      if (tool === "select" && !e.button && obj) {
        select(id);
        drag.current = { at: p, camera, entity: obj, handle };
      } else {
        if (tool === "select" && !e.button) pick("");
        drag.current = { at: { x: e.clientX, y: e.clientY }, camera };
      }
      return;
    }
    if (!first && tool !== "text" && tool !== "symbol") {
      e.currentTarget.setPointerCapture(e.pointerId);
      pressed.current = { x: e.clientX, y: e.clientY };
      begin(p);
      point(p);
      return;
    }
    if (first && distance(first, p) < 1) return;
    if (first && tool === "box" && (first.x === p.x || first.y === p.y)) return;
    const item = {
      ...make(tool, first || p, first ? p : undefined),
      id: uid(),
    };
    commit([...sheet.entities, item]);
    switchTool("select");
    select(item.id);
    if (tool === "text") {
      thread(true);
      requestAnimationFrame(() => label.current?.select());
    }
  }
  function moving(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current,
      o = d?.entity;
    const p = locate(e, tool === "wire" || !!(d?.handle && o?.kind === "wire"));
    point(p);
    if (!d || pending) return;
    if (!o) {
      const s = svg.current!.getScreenCTM()!.a;
      view({
        ...d.camera,
        x: d.camera.x - (e.clientX - d.at.x) / s,
        y: d.camera.y - (e.clientY - d.at.y) / s,
      });
    } else if (d.handle === 1) preview({ ...o, x: p.x, y: p.y, a: p.link });
    else if (d.handle === 2) preview({ ...o, x2: p.x, y2: p.y, b: p.link });
    else if (!o.a && !o.b) preview(translate(o, p.x - d.at.x, p.y - d.at.y));
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    if (
      pressed.current &&
      first &&
      distance(pressed.current, { x: e.clientX, y: e.clientY }) > 5
    )
      down(e);
    pressed.current = null;
    if (move && drag.current) replace(move);
    preview(undefined);
    drag.current = null;
  }
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (
        !active ||
        pending ||
        document.querySelector("dialog[open]") ||
        (e.target as HTMLElement).isContentEditable ||
        e.isComposing ||
        e.defaultPrevented
      )
        return;
      const mod = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase();
      if (mod && k === "s") {
        e.preventDefault();
        if (dirty || !sheet.version) save();
        return;
      }
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement).tagName,
        )
      )
        return;
      if (k === "escape") switchTool("select");
      else if (mod && k === "z") {
        e.preventDefault();
        history(!e.shiftKey);
      } else if (mod && k === "d") {
        e.preventDefault();
        duplicate();
      } else if (!mod && k === "w") switchTool("wire");
      else if (!mod && k === "l") switchTool("line");
      else if (!mod && k === "v") switchTool("select");
      else if (!mod && selected) {
        if (k === "delete" || k === "backspace") {
          e.preventDefault();
          remove();
        } else if (k === "r" && ["text", "symbol"].includes(selected.kind))
          replace({ ...selected, rotation: (selected.rotation + 90) % 360 });
        else if (k.startsWith("arrow") && !selected.a && !selected.b) {
          e.preventDefault();
          const step = e.shiftKey ? 1 : 10;
          replace(
            translate(
              selected,
              k === "arrowleft" ? -step : k === "arrowright" ? step : 0,
              k === "arrowup" ? -step : k === "arrowdown" ? step : 0,
            ),
          );
        }
      }
    }
    const target = svg.current?.ownerDocument.defaultView || window;
    target.addEventListener("keydown", shortcuts);
    return () => target.removeEventListener("keydown", shortcuts);
  });
  function exportFile(content: string, extension: string, mime: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = sheet.title + "." + extension;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function bounds() {
    const box = { x: 0, y: 0, w: 1400, h: 760 };
    let xmax = 1400,
      ymax = 760;
    for (const g of svg.current!.querySelectorAll<SVGGElement>(
      "g[data-id]:not([data-guide])",
    )) {
      const b = g.getBBox();
      if (b.x < 0) box.x = Math.min(box.x, Math.floor(b.x) - 5);
      if (b.y < 0) box.y = Math.min(box.y, Math.floor(b.y) - 5);
      if (b.x + b.width > 1400)
        xmax = Math.max(xmax, Math.ceil(b.x + b.width) + 5);
      if (b.y + b.height > 760)
        ymax = Math.max(ymax, Math.ceil(b.y + b.height) + 5);
    }
    return { ...box, w: xmax - box.x, h: ymax - box.y };
  }
  function download() {
    const clone = svg.current!.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll("[data-guide]").forEach((el) => el.remove());
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const size = bounds();
    clone.setAttribute("viewBox", [size.x, size.y, size.w, size.h].join(" "));
    clone.setAttribute("width", size.w + "mm");
    clone.setAttribute("height", size.h + "mm");
    exportFile(
      new XMLSerializer().serializeToString(clone),
      "svg",
      "image/svg+xml",
    );
  }
  if (!ready)
    return <div className="empty">{error || "Opening design sheets…"}</div>;
  const ghost =
    cursor && (tool === "symbol" || first)
      ? make(tool as Kind, first || cursor, first ? cursor : undefined)
      : null;
  const found = library.filter((d) =>
    (d.name + " " + d.id + " " + d.group + " " + d.tag)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const io = schedule(sheet.entities);
  const choice = library.find((d) => d.id === selected?.symbol);
  return (
    <section className="studio">
      <div className="cadbar row">
        <button
          title="Toggle symbols"
          aria-label="Toggle symbols"
          className={"icon " + (left ? "on" : "")}
          onClick={() => tree(!left)}
        >
          <PanelLeft size={18} />
        </button>
        <div className="cadTools">
          {tools.map(([t, name, Icon]) => (
            <button
              key={t}
              aria-label={name}
              title={name}
              aria-pressed={tool === t}
              onClick={() => switchTool(t)}
            >
              <Icon size={17} />
              <span>{name}</span>
            </button>
          ))}
        </div>
        <b className="divider" />
        <button
          title="Undo"
          disabled={!undo.current.length}
          onClick={() => history(true)}
        >
          <Undo2 size={17} />
        </button>
        <button
          title="Redo"
          disabled={!redo.current.length}
          onClick={() => history(false)}
        >
          <Redo2 size={17} />
        </button>
        <span />
        {layout.menu}
        <button
          className="primary"
          disabled={
            pending || !sheet.title.trim() || (!dirty && !!sheet.version)
          }
          onClick={() => save()}
        >
          <Save size={16} />
          {pending ? "Working…" : "Save"}
        </button>
        <button
          title="Toggle properties"
          aria-label="Toggle properties"
          className={"icon " + (right ? "on" : "")}
          onClick={() => thread(!right)}
        >
          <PanelRight size={18} />
        </button>
      </div>
      <div
        inert={pending}
        className={"work" + layout.classes}
        style={layout.style}
      >
        {left && (
          <>
            <aside className="library">
              <div className="row">
                <Workflow size={17} />
                <strong>Symbols</strong>
                <small className="count">{library.length}</small>
                <span />
                <button
                  className="icon"
                  title="Close symbols"
                  onClick={() => tree(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="find">
                <Search size={16} />
                <input
                  type="search"
                  placeholder="Find a component"
                  aria-label="Find a component"
                  value={query}
                  onChange={(e) => find(e.target.value)}
                />
              </div>
              <div className="scroll">
                {groups.map((group) => {
                  const options = found.filter((d) => d.group === group);
                  return options.length ? (
                    <details key={group} open>
                      <summary>
                        <ChevronDown size={15} />
                        {group}
                      </summary>
                      <div className="palette">
                        {options.map((d) => (
                          <button
                            key={d.id}
                            title={d.name}
                            aria-pressed={tool === "symbol" && symbol === d.id}
                            onClick={() => {
                              choose(d.id);
                              switchTool("symbol");
                            }}
                          >
                            <svg
                              width="38"
                              height="38"
                              viewBox="-34 -34 68 68"
                              fill="none"
                              stroke="currentColor"
                            >
                              <Glyph id={d.id} />
                            </svg>
                            {d.name}
                          </button>
                        ))}
                      </div>
                    </details>
                  ) : null;
                })}
                {!found.length && <p>No matching symbols</p>}
              </div>
            </aside>
            {layout.grip("width")}
          </>
        )}
        <main className="center">
          <div className="sheetBar row">
            <FolderOpen size={17} />
            <select
              aria-label="Open drawing"
              value={sheet.version ? sheet.id : ""}
              onChange={(e) => load(e.target.value)}
              disabled={pending}
            >
              <option value="" disabled>
                {sheet.title || "Untitled drawing"}
              </option>
              {list.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} · v{s.version}
                </option>
              ))}
            </select>
            <span />
            <small>
              {dirty
                ? "Unsaved changes"
                : sheet.version
                  ? "Saved · v" + sheet.version
                  : "New sheet"}
            </small>
            {sheet.version > 0 && (
              <button
                className="threadCount"
                title="Drawing comments"
                aria-label="Drawing comments"
                onClick={() => showDrawing(sheet)}
              >
                <MessageSquareText size={15} />
                {discussions.get(sheet.id)?.size || 0}
              </button>
            )}
            <button
              aria-label="Comment on drawing"
              title={
                dirty || !sheet.version
                  ? "Save the drawing before commenting"
                  : "Comment on drawing"
              }
              disabled={pending || dirty || !sheet.version}
              onClick={() => comment(sheet)}
            >
              <Plus size={14} />
              Comment
            </button>
            <button
              title="New drawing"
              disabled={pending}
              onClick={() => load("new")}
            >
              <FilePlus2 size={16} />
              New
            </button>
          </div>
          <div className="draftArea">
            <svg
              className="board"
              ref={svg}
              viewBox={[camera.x, camera.y, camera.w, camera.h].join(" ")}
              fontFamily="Inter, Arial, sans-serif"
              aria-label="Drawing canvas"
              data-tool={tool}
              onAuxClick={(e) => {
                if (e.button === 1) e.preventDefault();
              }}
              onPointerDown={down}
              onPointerMove={moving}
              onPointerUp={finish}
              onPointerCancel={() => {
                drag.current = null;
                pressed.current = null;
                begin(undefined);
                preview(undefined);
              }}
              onPointerLeave={() => point(undefined)}
              onWheel={(e) => zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, world(e))}
            >
              <defs>
                <pattern
                  id="draftDots"
                  width={scale < 0.7 ? 50 : 10}
                  height={scale < 0.7 ? 50 : 10}
                  patternUnits="userSpaceOnUse"
                >
                  <circle r={scale < 0.7 ? 2 : 1} fill="#cddef2" />
                </pattern>
              </defs>
              <rect width={1400} height={760} fill="white" stroke="#c7d2df" />
              {grid && (
                <rect
                  data-guide=""
                  width={1400}
                  height={760}
                  fill="url(#draftDots)"
                />
              )}
              <rect
                x={36}
                y={36}
                width={1328}
                height={688}
                fill="none"
                stroke="#b7c8df"
                strokeWidth={1.5}
              />
              {[...visible, ...(ghost ? [ghost] : [])].map((e) => {
                const active = e.id === selection,
                  isGhost = e === ghost;
                const color = inks[e.layer];
                return (
                  <g
                    key={e.id}
                    data-id={e.id}
                    data-guide={isGhost ? "" : undefined}
                    opacity={isGhost ? 0.48 : 1}
                    color={color}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <Shape e={e} />
                    <g data-guide="" className="targets">
                      {["symbol", "text"].includes(e.kind) ? (
                        <rect
                          x={e.x - (e.kind === "text" ? 5 : 31)}
                          y={e.y - 31}
                          width={
                            e.kind === "text"
                              ? Math.max(50, e.label.length * 10)
                              : 62
                          }
                          height={62}
                          rx="5"
                          stroke={active ? "#2772ed" : "transparent"}
                          strokeDasharray="6 4"
                          fill={active ? "#2a72fa12" : "transparent"}
                        />
                      ) : (
                        <g
                          color="transparent"
                          stroke="transparent"
                          strokeWidth={14 / scale}
                        >
                          <Shape e={e} />
                        </g>
                      )}
                      {active &&
                        e.x2 != null &&
                        [e, end(e)].map((p, j) => (
                          <circle
                            key={j}
                            data-end={j + 1}
                            cx={p.x}
                            cy={p.y}
                            r={7 / scale}
                            stroke="#2472ed"
                            fill="white"
                          />
                        ))}
                      {tool === "wire" &&
                        ports(e).map((p, j) => (
                          <circle
                            key={j}
                            cx={p.x}
                            cy={p.y}
                            r={6 / scale}
                            fill="white"
                            stroke="#167571"
                          />
                        ))}
                    </g>
                  </g>
                );
              })}
              {cursor && cursor.link && (
                <circle
                  data-guide=""
                  cx={cursor.x}
                  cy={cursor.y}
                  r={9 / scale}
                  fill="#17b099"
                />
              )}
            </svg>
            {!sheet.entities.length && tool === "select" && (
              <div className="startDrawing">
                <FilePenLine size={34} />
                <h2>Start a drawing</h2>
                <p>Pick a tool or place a symbol on the sheet.</p>
                <button className="outline" onClick={() => load("example")}>
                  <Workflow size={17} />
                  Try the pump station example
                </button>
              </div>
            )}
            <div className="zoomTools">
              <button title="Zoom out" onClick={() => zoom(1 / 1.25)}>
                <Minus size={16} />
              </button>
              <button title="Fit drawing" onClick={() => view(home)}>
                {Math.round(scale * 100)}%
              </button>
              <button title="Zoom in" onClick={() => zoom(1.25)}>
                <Plus size={16} />
              </button>
              <button title="Fit all objects" onClick={() => view(bounds())}>
                <Maximize size={16} />
              </button>
            </div>
          </div>
          <div className="draftFoot row">
            <small>
              {first ? "Choose the end point · Esc cancels" : hint[tool]}
            </small>
            <span />
            <small>{cursor ? cursor.x + ", " + cursor.y + " mm" : ""}</small>
            <button aria-pressed={grid} onClick={() => showGrid(!grid)}>
              <Grid2X2 size={14} />
              Grid
            </button>
            <button aria-pressed={snap} onClick={() => snapping(!snap)}>
              <Magnet size={14} />
              Snap
            </button>
          </div>
        </main>
        {right && (
          <>
            {layout.grip("detail")}
            <aside className="inspector">
              <div className="row">
                <FilePenLine size={17} />
                <strong>Properties</strong>
                <span />
                <button
                  title="Close properties"
                  className="icon"
                  onClick={() => thread(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="scroll">
                <label>
                  Drawing name
                  <input
                    maxLength={96}
                    value={sheet.title}
                    onChange={(e) => edit({ title: e.target.value })}
                  />
                </label>
                <small>{project} · 1,400 × 760 mm</small>
                <hr />
                {selected ? (
                  <div className="stack">
                    <div className="row">
                      <strong>{choice?.name || selected.kind}</strong>
                      <span />
                      <button title="Duplicate" onClick={duplicate}>
                        <Copy size={16} />
                      </button>
                      <button
                        className="deleteMark"
                        title="Delete object"
                        aria-label="Delete object"
                        onClick={remove}
                      >
                        <Trash2 size={16} />
                        Delete
                      </button>
                    </div>
                    {["symbol", "text"].includes(selected.kind) && (
                      <label>
                        Label
                        <input
                          ref={label}
                          maxLength={180}
                          value={selected.label}
                          onChange={(e) =>
                            replace({ ...selected, label: e.target.value })
                          }
                        />
                      </label>
                    )}
                    <div className="coords">
                      {(["x", "y", "x2", "y2"] as const).map(
                        (k) =>
                          selected[k] != null && (
                            <label key={k}>
                              {k.toUpperCase()} · mm
                              <input
                                type="number"
                                disabled={!!(selected.a || selected.b)}
                                value={selected[k]}
                                onChange={(e) =>
                                  replace({
                                    ...selected,
                                    [k]: Number(e.target.value),
                                  })
                                }
                              />
                            </label>
                          ),
                      )}
                    </div>
                    {["symbol", "text"].includes(selected.kind) && (
                      <button
                        className="outline"
                        onClick={() =>
                          replace({
                            ...selected,
                            rotation: (selected.rotation + 90) % 360,
                          })
                        }
                      >
                        <RotateCw size={15} />
                        Rotate · {selected.rotation}°
                      </button>
                    )}
                    {selected.kind === "wire" && (
                      <>
                        <button
                          className="outline"
                          onClick={() =>
                            replace({ ...selected, bend: !selected.bend })
                          }
                        >
                          Flip wire elbow
                        </button>
                        <small>
                          {Number(!!selected.a) + Number(!!selected.b)} linked
                          terminals · Drag an endpoint to reconnect
                        </small>
                      </>
                    )}
                  </div>
                ) : (
                  <div>
                    <strong>Sheet tools</strong>
                    <p>{sheet.entities.length} objects · 10 mm grid</p>
                    <div className="stack">
                      <button
                        className="outline"
                        onClick={() => load("example")}
                      >
                        <Workflow size={16} />
                        Pump station example
                      </button>
                      <button
                        className="outline"
                        onClick={() => load("control")}
                      >
                        <Workflow size={16} />
                        PLC control example
                      </button>
                    </div>
                  </div>
                )}
                <hr />
                {io.length > 0 && (
                  <>
                    <details className="schedule" open>
                      <summary>I/O schedule · {io.length}</summary>
                      {io.map((row) => (
                        <button
                          className="row"
                          key={row.id}
                          onClick={() => {
                            switchTool("select");
                            select(row.id);
                          }}
                        >
                          <small>{row.type}</small>
                          {row.channel}
                          <span />
                          {row.device}
                        </button>
                      ))}
                      <button
                        className="blue"
                        onClick={() => {
                          const safe = (v: string) =>
                            '"' +
                            (/^[=+@\-\s]/.test(v) ? "'" : "") +
                            v.replaceAll('"', '""') +
                            '"';
                          exportFile(
                            [
                              ["Type", "Channel", "Linked device"],
                              ...io.map((r) => [r.type, r.channel, r.device]),
                            ]
                              .map((row) => row.map(safe).join(","))
                              .join("\r\n"),
                            "csv",
                            "text/csv",
                          );
                        }}
                      >
                        <Download size={15} />
                        Download I/O CSV
                      </button>
                    </details>
                    <hr />
                  </>
                )}
                <strong>{selected ? "Object layer" : "Drawing layer"}</strong>
                <div className="layerList">
                  {layers.map((k) => (
                    <div key={k} className="row">
                      <button
                        aria-pressed={(selected?.layer || layer) === k}
                        onClick={() => {
                          hide(hidden.filter((h) => h !== k));
                          if (selected) replace({ ...selected, layer: k });
                          else paint(k);
                        }}
                      >
                        <i style={{ background: inks[k] }} />
                        {k}
                        <span />
                        {(selected?.layer || layer) === k && (
                          <Check size={15} />
                        )}
                      </button>
                      <button
                        title={(hidden.includes(k) ? "Show " : "Hide ") + k}
                        onClick={() => {
                          if (selected?.layer === k) pick("");
                          hide(
                            hidden.includes(k)
                              ? hidden.filter((h) => h !== k)
                              : [...hidden, k],
                          );
                        }}
                      >
                        {hidden.includes(k) ? (
                          <EyeOff size={16} />
                        ) : (
                          <Eye size={16} />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
                <hr />
                <div className="stack exports">
                  <button
                    className="outline"
                    disabled={pending}
                    onClick={() => save(true)}
                  >
                    <FileStack size={16} />
                    Save a copy
                  </button>
                  <button
                    className="outline"
                    onClick={() =>
                      exportFile(
                        drawingDxf(svg.current!, visible),
                        "dxf",
                        "application/dxf",
                      )
                    }
                  >
                    <Download size={16} />
                    Export DXF
                  </button>
                  <div className="row">
                    <button className="outline" onClick={download}>
                      <Download size={16} />
                      SVG
                    </button>
                    <button
                      className="outline"
                      onClick={() => {
                        const prev = camera;
                        view(bounds());
                        setTimeout(() => {
                          (
                            svg.current?.ownerDocument.defaultView || window
                          ).print();
                          view(prev);
                        }, 100);
                      }}
                    >
                      <Printer size={16} />
                      Print / PDF
                    </button>
                  </div>
                  <small>
                    Exports include visible layers. Concept drawings require
                    engineering review.
                  </small>
                </div>
              </div>
            </aside>
          </>
        )}
      </div>
      {error && (
        <button className="warning" onClick={() => fail("")}>
          {error} ×
        </button>
      )}
    </section>
  );
}
