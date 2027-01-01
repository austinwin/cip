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
type Session = { open: Tab[]; visible: Tab[]; focus: Tab; ratio: number };
export function useTabs(key: string, design: boolean, entry: string) {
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
  const visible = wide || s.visible.length < 2 ? s.visible : [s.focus];
  const dual = visible.length === 2;
  const [mounted, mount] = useState(visible.includes("cad"));
  useEffect(() => {
    if (visible.includes("cad")) mount(true);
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
  function pair(a: Tab, b: Tab) {
    set({
      ...s,
      open: available.filter((t) => s.open.includes(t) || [a, b].includes(t)),
      visible: [a, b],
      focus: a,
    });
  }
  function close(t: Tab) {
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
  function pane(t: Tab) {
    const focus = () => {
      if (s.focus !== t) open(t);
    };
    return {
      hidden: !visible.includes(t),
      "data-pane": t,
      style: { order: visible.indexOf(t) * 2 },
      onPointerDownCapture: focus,
      onFocusCapture: focus,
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
            {split ? "Show beside " + items[s.focus].name : "Workspaces"}
          </strong>
          {available
            .filter((t) => !split || t !== s.focus)
            .map((t) => {
              const { name, icon: Icon } = items[t];
              return (
                <button
                  key={t}
                  aria-label={(split ? "Split with " : "Open ") + name}
                  onClick={() => (split ? pair(s.focus, t) : open(t))}
                >
                  <Icon size={16} />
                  {name}
                  <span />
                  {!split && s.open.includes(t) && <Check size={15} />}
                </button>
              );
            })}
          {split && dual && (
            <button
              onClick={() => set({ ...s, visible: [...visible].reverse() })}
            >
              <ArrowLeftRight size={16} />
              Swap panes
            </button>
          )}
          {!split && (
            <button onClick={() => set(defaults)}>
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
      {s.open.map((t) => {
        const { name, icon: Icon } = items[t];
        return (
          <div className="tabPair" key={t} data-visible={visible.includes(t)}>
            <button aria-pressed={t === s.focus} onClick={() => open(t)}>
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
          onClick={() => set({ ...s, visible: [s.focus] })}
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
      aria-orientation="vertical"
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
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          ratio((e.clientX / innerWidth) * 100);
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
    mounted: mounted || visible.includes("cad"),
    visible,
    focus: s.focus,
    style: { "--split": s.ratio + "%" } as React.CSSProperties,
  };
}
