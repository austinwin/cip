import { WindowSlot, type Floats, type Edge } from "./Floating";
import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import {
  PanelsTopLeft,
  Compass,
  MessageSquareText,
  Plus,
  X,
  Columns2,
  ArrowLeftRight,
  PanelRightClose,
  RotateCcw,
  Check,
} from "lucide-react";

const items = {
  review: { name: "Review", icon: PanelsTopLeft },
  cad: { name: "Design", icon: Compass },
  log: { name: "Comments log", icon: MessageSquareText },
};
type Tab = keyof typeof items;
type Session = {
  open: Tab[];
  visible: Tab[];
  focus: Tab;
  ratio: number;
  stacked?: boolean;
};
export function useTabs(
  key: string,
  design: boolean,
  entry: string,
  floats: Floats,
) {
  const available = (Object.keys(items) as Tab[]).filter(
    (t) => design || t !== "cad",
  );
  const defaults: Session = {
    open: available,
    visible: ["review"],
    focus: "review",
    ratio: 50,
  };
  const [wide, resize] = useState(innerWidth >= 840);
  const [s, set] = useState<Session>(() => {
    let saved = defaults;
    try {
      const old = JSON.parse(localStorage.getItem(key) || "null");
      if (
        old &&
        old.open.every((t) => available.includes(t)) &&
        old.visible.every((t) => old.open.includes(t)) &&
        old.visible.length <= 2 &&
        (old.visible.includes(old.focus) || !old.open.length)
      )
        saved = old;
    } catch {}
    const direct =
      entry === "design" && design
        ? "cad"
        : entry === "comments"
          ? "log"
          : entry === "issues"
            ? "review"
            : null;
    if (!direct) return saved;
    return {
      ...saved,
      open: available.filter((t) => saved.open.includes(t) || t === direct),
      visible: [direct],
      focus: direct,
    };
  });
  const detached = (t: Tab) => !!floats.places[t];
  const remaining = s.open.filter((t) => !detached(t));
  const shown = s.visible.filter((t) => !detached(t));
  if (!shown.length && remaining.length) shown.push(remaining[0]);
  const focus = shown.includes(s.focus) ? s.focus : shown[0] || s.focus;
  const visible = wide || shown.length < 2 ? shown : [focus];
  const dual = visible.length === 2;
  const [mounted, mount] = useState(visible.includes("cad"));
  useEffect(() => {
    if (visible.includes("cad") || detached("cad")) mount(true);
    try {
      localStorage.setItem(key, JSON.stringify(s));
    } catch {}
  }, [s, key, wide]);
  useEffect(() => {
    const adapt = () => resize(innerWidth >= 840);
    window.addEventListener("resize", adapt);
    return () => window.removeEventListener("resize", adapt);
  }, []);
  function open(t: Tab) {
    if (detached(t)) {
      floats.raise(t);
      floats.windows.get(t)?.focus();
      return;
    }
    set((prev) => ({
      ...prev,
      open: available.filter((x) => x === t || prev.open.includes(x)),
      focus: t,
      visible: prev.visible.includes(t)
        ? prev.visible
        : prev.visible.length === 2 && wide
          ? prev.visible.map((x) => (x === prev.focus ? t : x))
          : [t],
    }));
  }
  function pair(a: Tab, b: Tab, stacked = false) {
    floats.dock(a);
    floats.dock(b);
    set({
      ...s,
      open: available.filter((t) => s.open.includes(t) || [a, b].includes(t)),
      visible: [a, b],
      stacked,
      focus: a,
    });
  }
  function close(t: Tab) {
    floats.dock(t);
    const rest = s.open.filter((x) => x !== t);
    const view = visible.filter((x) => x !== t);
    if (!view.length && rest.length) view.push(rest[0]);
    set({
      ...s,
      open: rest,
      visible: view,
      focus: view.includes(s.focus) ? s.focus : view[0] || "review",
    });
  }
  function dock(t: Tab, edge?: Edge) {
    const other =
      visible.find((v) => v !== t) || remaining.find((v) => v !== t);
    if (edge && other && wide) {
      const first = edge === "left" || edge === "top",
        stacked = edge === "top" || edge === "bottom";
      pair(first ? t : other, first ? other : t, stacked);
    } else
      set((prev) => ({
        ...prev,
        open: available.filter((x) => x === t || prev.open.includes(x)),
        visible: [t],
        focus: t,
      }));
  }
  function slot(t: Tab, children: React.ReactNode) {
    return (
      <WindowSlot
        id={t}
        title={items[t].name}
        floats={floats}
        onDock={(edge) => dock(t, edge)}
      >
        {children}
      </WindowSlot>
    );
  }
  function pane(t: Tab) {
    const activate = () => {
      if (!detached(t) && s.focus !== t) open(t);
    };
    return {
      hidden: !visible.includes(t) && !detached(t),
      "data-pane": t,
      style: { order: visible.indexOf(t) * 2 },
      onPointerDownCapture: activate,
      onFocusCapture: activate,
    };
  }
  function menu(split: boolean) {
    const name = split ? "Split tabs" : "Open tab";
    return (
      <details
        className="tabMenu"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node))
            e.currentTarget.open = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.open = false;
        }}
      >
        <summary aria-label={name} title={name}>
          {split ? <Columns2 size={17} /> : <Plus size={18} />}
        </summary>
        <div
          onClick={(e) => {
            if ((e.target as Element).closest("button"))
              e.currentTarget.closest("details")!.open = false;
          }}
        >
          <strong>
            {split ? "Show beside " + items[focus].name : "Workspaces"}
          </strong>
          {available
            .filter((t) => !split || t !== focus)
            .map((t) => {
              const { name, icon: Icon } = items[t];
              return (
                <button
                  key={t}
                  aria-label={(split ? "Split with " : "Open ") + name}
                  onClick={() => (split ? pair(focus, t) : open(t))}
                >
                  <Icon size={16} />
                  {name}
                  <span />
                  {!split && s.open.includes(t) && <Check size={15} />}
                </button>
              );
            })}
          {!split &&
            s.open.map((t) => (
              <button
                key={t}
                title={"Pop out " + items[t].name}
                onClick={() => floats.open(t, true)}
              >
                <ExternalLink size={15} />
                Pop out {items[t].name}
              </button>
            ))}
          {split && dual && (
            <button
              onClick={() => set({ ...s, visible: [...visible].reverse() })}
            >
              <ArrowLeftRight size={16} />
              Swap panes
            </button>
          )}
          {!split && (
            <button
              onClick={() => {
                available.forEach(floats.dock);
                set(defaults);
              }}
            >
              <RotateCcw size={16} />
              Reset tabs
            </button>
          )}
        </div>
      </details>
    );
  }
  const bar = (count: number) => (
    <>
      {remaining.map((t) => {
        const { name, icon: Icon } = items[t];
        return (
          <div className="tabPair" key={t} data-visible={visible.includes(t)}>
            <button
              aria-pressed={t === focus}
              title={name + " · Drag to float or dock"}
              onPointerDown={(e) => floats.drag(e, t, (edge) => dock(t, edge))}
              onClick={() => open(t)}
            >
              <Icon size={16} />
              {name}
              {t === "log" && <small>{count}</small>}
            </button>
            <button
              aria-label={"Close " + name}
              title={"Close " + name}
              onClick={() => close(t)}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
      {menu(false)}
      {wide && visible.length > 0 && menu(true)}
      {dual && (
        <button
          className="endSplit"
          title="End split"
          aria-label="End split"
          onClick={() => set({ ...s, visible: [focus], focus })}
        >
          <PanelRightClose size={17} />
        </button>
      )}
      <b className="divider" />
    </>
  );
  const ratio = (v: number) =>
    set((old) => ({
      ...old,
      ratio: Math.max(34, Math.min(66, Math.round(v))),
    }));
  const divider = dual ? (
    <div
      className="tabDivider"
      role="separator"
      tabIndex={0}
      aria-label="Resize workspaces"
      aria-orientation={s.stacked ? "horizontal" : "vertical"}
      aria-valuenow={s.ratio}
      aria-valuemin={34}
      aria-valuemax={66}
      title="Drag to resize · Double-click for equal widths"
      onDoubleClick={() => ratio(50)}
      onKeyDown={(e) => {
        if (["ArrowLeft", "ArrowRight", "Home"].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          ratio(
            e.key === "Home" ? 50 : s.ratio + (e.key === "ArrowLeft" ? -2 : 2),
          );
        }
      }}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          const r = e.currentTarget.parentElement!.getBoundingClientRect();
          ratio(
            100 *
              (s.stacked
                ? (e.clientY - r.top) / r.height
                : (e.clientX - r.left) / r.width),
          );
        }
      }}
    />
  ) : null;
  const empty = !visible.length && (
    <div className="emptyTabs">
      <h2>Open a workspace</h2>
      {available.map((t) => {
        const { name, icon: Icon } = items[t];
        return (
          <button key={t} className="outline" onClick={() => open(t)}>
            <Icon size={18} />
            {name}
          </button>
        );
      })}
    </div>
  );
  return {
    dual,
    wide,
    open,
    pair,
    bar,
    pane,
    divider,
    empty,
    slot,
    stacked: s.stacked && dual,
    detached,
    mounted: mounted || visible.includes("cad") || detached("cad"),
    visible,
    focus,
    style: { "--split": s.ratio + "%" } as React.CSSProperties,
  };
}
