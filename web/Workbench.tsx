import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from "react";
import {
  GripVertical,
  ArrowLeftRight,
  ArrowUpDown,
  Plus,
  X,
  ChevronDown,
  PanelLeft,
  PanelRight,
  PanelBottom,
  PanelTop,
  PanelsTopLeft,
  RotateCcw,
  Maximize2,
  Check,
  FolderOpen,
  MessageSquareText,
  Table2,
  History,
  Layers,
} from "lucide-react";
import "./workbench.css";

const panes = {
  files: ["Documents", FolderOpen],
  details: ["Issue details", MessageSquareText],
  issues: ["Issue register", Table2],
  views: ["Open views", Layers],
  activity: ["Activity", History],
} as const;
const edges = {
  left: PanelLeft,
  right: PanelRight,
  bottom: PanelBottom,
  top: PanelTop,
};
type Pane = keyof typeof panes;
type Edge = keyof typeof edges;
const keys = Object.keys(panes) as Pane[];
const sides = Object.keys(edges) as Edge[];
type Layout = {
  at: Record<Pane, Edge>;
  open: Pane[];
  size: Record<Edge, number>;
  collapsed: boolean;
};
function defaults(small: boolean): Layout {
  return {
    at: {
      files: "left",
      details: "right",
      issues: "bottom",
      views: "left",
      activity: "right",
    },
    open: small
      ? []
      : ["files", "details", ...(innerHeight >= 720 ? ["issues" as Pane] : [])],
    size: { left: 252, right: 320, bottom: 168, top: 168 },
    collapsed: false,
  };
}
function restore(key: string, small: boolean) {
  try {
    const v: Layout = JSON.parse(localStorage.getItem(key) || "null");
    if (
      v &&
      keys.every((p) => sides.includes(v.at[p])) &&
      sides.every((s) => Number.isFinite(v.size[s])) &&
      v.open.every((p) => keys.includes(p)) &&
      new Set(v.open).size === v.open.length
    )
      return v;
  } catch {}
  return defaults(small);
}

// One tooltip surface for ribbon, drawing tools, dock controls and tab icons.
// Render outside scrolling containers, and include keyboard focus and disabled tools.
export function Tooltips() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tip = ref.current!;
    let timer: number;
    let target: HTMLElement | null = null;
    function hide() {
      clearTimeout(timer);
      tip.hidden = true;
      target = null;
    }
    function enter(e: Event) {
      const el = (e.target as Element)?.closest?.<HTMLElement>(
        "button,summary,[role=separator],select,input[type=color]",
      );
      if (el === target) return;
      hide();
      if (!el || !el.closest("header,.workspaces")) return;
      const label =
        el.title || el.getAttribute("aria-label") || el.innerText.trim();
      if (
        !label ||
        (!el.querySelector("svg") &&
          !el.title &&
          !el.getAttribute("aria-label"))
      )
        return;
      target = el;
      timer = window.setTimeout(() => {
        if (!el.isConnected) return;
        const r = el.getBoundingClientRect();
        tip.textContent = label;
        tip.hidden = false;
        tip.style.left =
          Math.max(
            6,
            Math.min(
              innerWidth - tip.offsetWidth - 6,
              r.left + r.width / 2 - tip.offsetWidth / 2,
            ),
          ) + "px";
        tip.style.top =
          (r.bottom + tip.offsetHeight + 10 < innerHeight
            ? r.bottom + 6
            : r.top - tip.offsetHeight - 6) + "px";
      }, 380);
    }
    const events = [
      "pointerdown",
      "focusout",
      "keydown",
      "scroll",
      "pointercancel",
    ];
    document.addEventListener("pointerover", enter, true);
    document.addEventListener("focusin", enter, true);
    events.forEach((e) => document.addEventListener(e, hide, true));
    window.addEventListener("blur", hide);
    return () => {
      hide();
      document.removeEventListener("pointerover", enter, true);
      document.removeEventListener("focusin", enter, true);
      events.forEach((e) => document.removeEventListener(e, hide, true));
      window.removeEventListener("blur", hide);
    };
  }, []);
  return <div className="toolHint" role="tooltip" hidden ref={ref} />;
}

export function useWorkbench(id: string, dual: boolean) {
  const [width, resize] = useState(innerWidth);
  const narrow = dual || width <= 980;
  const key = "bench:2:" + id + (narrow ? ":compact" : "");
  const [config, put] = useState(() => restore(key, narrow));
  const [focus, setFocus] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const [drop, preview] = useState<{ pane: Pane; edge?: Edge }>();
  useEffect(() => {
    const onResize = () => resize(innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => {
    put(restore(key, narrow));
    setFocus(false);
  }, [key]);
  function change(fn: (old: Layout) => Layout) {
    put((old) => {
      const next = fn(old);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
      return next;
    });
  }
  function show(p: Pane, visible = true, edge?: Edge) {
    if (visible) setFocus(false);
    change((old) => {
      const at = edge ? { ...old.at, [p]: edge } : old.at;
      const rest = old.open.filter(
        (v) => v !== p && !(visible && narrow && at[v] !== at[p]),
      );
      return { ...old, at, open: visible ? [...rest, p] : rest };
    });
  }
  const group = (s: Edge) =>
    focus ? [] : config.open.filter((p) => config.at[p] === s);
  const selected = (p: Pane) => group(config.at[p]).at(-1) === p;
  const reset = () => {
    setFocus(false);
    change(() => defaults(narrow));
  };
  function drag(e: PointerEvent, pane: Pane) {
    if (e.button !== 0) return;
    const r = root.current!.getBoundingClientRect(),
      x = e.clientX,
      y = e.clientY;
    let moved = false,
      edge: Edge | undefined;
    const move = (evt: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(evt.clientX - x, evt.clientY - y) < 5) return;
      moved = true;
      const a = (evt.clientX - r.left) / r.width,
        b = (evt.clientY - r.top) / r.height;
      edge = undefined;
      if (a >= 0 && a <= 1 && b >= 0 && b <= 1) {
        const closest = Math.min(a, b, 1 - a, 1 - b);
        if (closest < 0.32)
          edge =
            closest === a
              ? "left"
              : closest === 1 - a
                ? "right"
                : closest === b
                  ? "top"
                  : "bottom";
      }
      preview({ pane, edge });
    };
    const cancel = () => {
      preview(undefined);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", escape);
    };
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") cancel();
    }
    function finish() {
      cancel();
      if (moved) {
        const block = (click: MouseEvent) => {
          click.preventDefault();
          click.stopImmediatePropagation();
        };
        window.addEventListener("click", block, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", block, true), 0);
        if (edge) show(pane, true, edge);
      }
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", escape);
  }
  function menu(name: string, icon: ReactNode, children: ReactNode) {
    return (
      <details
        className={
          name === "Workspace layout" ? "dockMenu layoutMenu" : "dockMenu"
        }
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node))
            e.currentTarget.open = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.open = false;
        }}
      >
        <summary
          aria-label={name}
          title={name}
          onClick={(e) => {
            const el = e.currentTarget.parentElement!,
              rect = e.currentTarget.getBoundingClientRect();
            const parent = el.closest(".dual .review")?.getBoundingClientRect();
            el.style.setProperty(
              "--menu-x",
              Math.max(
                4,
                Math.min(
                  rect.right - (parent?.left || 0) - 190,
                  (parent?.width || innerWidth) - 208,
                ),
              ) + "px",
            );
            el.style.setProperty(
              "--menu-y",
              Math.max(
                4,
                Math.min(
                  rect.bottom - (parent?.top || 0) + 3,
                  (parent?.height || innerHeight) - 324,
                ),
              ) + "px",
            );
          }}
        >
          {icon}
        </summary>
        <div
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("button:not([data-keep])"))
              e.currentTarget.closest("details")!.open = false;
          }}
        >
          {children}
        </div>
      </details>
    );
  }
  const list = (s?: Edge) =>
    keys.map((p) => {
      const [name, Icon] = panes[p];
      if (!s)
        return (
          <label key={p}>
            <input
              type="checkbox"
              checked={config.open.includes(p) && !focus}
              onChange={(e) => show(p, e.target.checked)}
            />
            {name}
          </label>
        );
      return (
        <button
          key={p}
          title={"Add " + name + " to " + s}
          aria-label={s ? "Add " + name + " to " + s : name}
          onClick={() => show(p, !!s || !selected(p), s)}
        >
          <Icon size={15} />
          {name}
          {config.open.includes(p) && (!s || config.at[p] === s) && (
            <Check size={14} />
          )}
        </button>
      );
    });
  function frame(center: ReactNode, contents: Record<Pane, ReactNode>) {
    function dock(s: Edge) {
      const tabs = group(s),
        current = tabs.at(-1);
      if (!current) return null;
      const [name, Icon] = panes[current];
      const horizontal = s === "bottom" || s === "top";
      const min = horizontal
          ? current === "files" || current === "details"
            ? 210
            : 122
          : 218,
        max = horizontal
          ? Math.max(min, innerHeight * 0.43)
          : Math.max(min, Math.min(550, width * 0.34));
      const size = Math.max(min, Math.min(max, config.size[s]));
      const adjust = (v: number) =>
        change((c) => ({
          ...c,
          size: { ...c.size, [s]: Math.round(Math.max(min, Math.min(max, v))) },
        }));
      const direction = s === "bottom" || s === "right" ? -1 : 1;
      const grip = (
        <div
          className="dockGrip"
          role="separator"
          aria-label={"Resize " + name.toLowerCase()}
          title="Drag to resize · Double-click to reset"
          tabIndex={0}
          aria-valuenow={Math.round(size)}
          aria-valuemin={min}
          aria-valuemax={Math.floor(max)}
          aria-orientation={horizontal ? "horizontal" : "vertical"}
          onDoubleClick={() => adjust(defaults(narrow).size[s])}
          onKeyDown={(e) => {
            if (e.key === "Home") {
              e.preventDefault();
              adjust(defaults(narrow).size[s]);
              return;
            }
            const i = (
              horizontal
                ? ["ArrowUp", "ArrowDown"]
                : ["ArrowLeft", "ArrowRight"]
            ).indexOf(e.key);
            if (i >= 0) {
              e.stopPropagation();
              e.preventDefault();
              adjust(size + (i ? 16 : -16) * direction);
            }
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            e.currentTarget.dataset.origin = String(
              size - direction * (horizontal ? e.clientY : e.clientX),
            );
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              adjust(
                Number(e.currentTarget.dataset.origin) +
                  direction * (horizontal ? e.clientY : e.clientX),
              );
          }}
        />
      );
      return (
        <div className={"dock " + s} data-dock={s} style={{ flexBasis: size }}>
          {grip}
          <section className="dockBody">
            <div
              className="dockTitle"
              onPointerDown={(e) => {
                if (!(e.target as Element).closest("button,details,select"))
                  drag(e, current);
              }}
            >
              <GripVertical size={15} className="dragHandle" />
              <Icon size={15} />
              <strong>{name}</strong>
              {menu(
                "Add tab to " + s,
                <Plus size={16} />,
                <>
                  <b>Add pane</b>
                  {list(s)}
                </>,
              )}
              {menu(
                "Move " + name,
                <ChevronDown size={15} />,
                <>
                  <b>Dock pane</b>
                  {sides.map((to) => {
                    const Symbol = edges[to];
                    return (
                      <button key={to} onClick={() => show(current, true, to)}>
                        <Symbol size={15} />
                        Dock {to}
                        {to === s && <Check size={14} />}
                      </button>
                    );
                  })}
                </>,
              )}
              <button
                title={"Close " + name.toLowerCase()}
                aria-label={
                  current === "details"
                    ? "Close details"
                    : "Close " + name.toLowerCase()
                }
                onClick={() => show(current, false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="dockContent" key={current}>
              {contents[current]}
            </div>
            {tabs.length > 1 && (
              <div className="dockTabs">
                {keys
                  .filter((p) => tabs.includes(p))
                  .map((p) => (
                    <div key={p} className={current === p ? "chosen" : ""}>
                      <button
                        title={"Show " + panes[p][0] + " · Drag to dock"}
                        aria-pressed={p === current}
                        onPointerDown={(e) => drag(e, p)}
                        onClick={() => show(p)}
                      >
                        {panes[p][0]}
                      </button>
                      <button
                        aria-label={"Close " + panes[p][0] + " tab"}
                        onClick={() => show(p, false)}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      );
    }
    return (
      <div className={"work bench" + (narrow ? " compact" : "")} ref={root}>
        {dock("left")}
        <div className="drawingColumn">
          {dock("top")}
          {center}
          {dock("bottom")}
        </div>
        {dock("right")}
        {drop && (
          <div className="dropGuide">
            {sides.map((s) => (
              <div key={s} className={s + (drop.edge === s ? " target" : "")}>
                Dock {s}
              </div>
            ))}
            <strong>{panes[drop.pane][0]} · Esc to cancel</strong>
          </div>
        )}
      </div>
    );
  }
  return {
    narrow,
    frame,
    collapsed: config.collapsed,
    collapse: () => change((c) => ({ ...c, collapsed: !c.collapsed })),
    left: selected("files"),
    right: selected("details"),
    register: selected("issues"),
    tree: (v: boolean) => show("files", v),
    thread: (v: boolean) => show("details", v),
    table: (v: boolean) => show("issues", v),
    menu: menu(
      "Workspace layout",
      <>
        <PanelsTopLeft size={17} />
        <span>Layout</span>
      </>,
      <>
        <b>Workspace panes</b>
        {list()}
        <hr />
        {!narrow && (
          <button
            data-keep
            title="Swap sides"
            onClick={() =>
              change((c) => {
                const at = { ...c.at };
                for (const p of keys)
                  if (at[p] === "left" || at[p] === "right")
                    at[p] = at[p] === "left" ? "right" : "left";
                return {
                  ...c,
                  at,
                  size: { ...c.size, left: c.size.right, right: c.size.left },
                };
              })
            }
          >
            <ArrowLeftRight size={15} />
            Swap sides
          </button>
        )}
        <button
          title="Move issue register"
          onClick={() =>
            show("issues", true, config.at.issues === "top" ? "bottom" : "top")
          }
        >
          <ArrowUpDown size={15} />
          Move register {config.at.issues === "top" ? "below" : "above"}
        </button>
        <button
          title={focus ? "Restore panels" : "Focus on drawing"}
          onClick={() => setFocus(!focus)}
        >
          <Maximize2 size={15} />
          {focus ? "Restore panels" : "Focus on drawing"}
        </button>
        <button title="Reset layout" onClick={reset}>
          <RotateCcw size={15} />
          Reset layout
        </button>
      </>,
    ),
  };
}
