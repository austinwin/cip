import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  AppWindow,
  ExternalLink,
  GripVertical,
  PanelLeft,
  PanelRight,
  PanelTop,
  PanelBottom,
  PanelsTopLeft,
  Minimize2,
  Maximize2,
} from "lucide-react";
import "./floating.css";

const docks = {
  left: PanelLeft,
  right: PanelRight,
  top: PanelTop,
  bottom: PanelBottom,
};
export type Edge = keyof typeof docks;
const sides = Object.keys(docks) as Edge[];
type Box = { x: number; y: number; w: number; h: number };
type Place = Box & { screen?: Box };
type Target = Edge | "float" | "pop";
type Dock = (edge?: Edge) => void;
const clamp = (n: number, max: number) =>
  Math.min(Math.max(0, n), Math.max(0, max));
function constrain(b: Box) {
  const w = Math.min(innerWidth, Math.max(300, b.w)),
    h = Math.min(innerHeight, Math.max(180, b.h));
  return {
    x: clamp(b.x, innerWidth - w),
    y: clamp(b.y, innerHeight - h),
    w,
    h,
  };
}
type Snap = { box: Box; label: string; edge?: Edge };
function panelTarget(
  id: string,
  x: number,
  y: number,
  start?: Box,
): Snap | undefined {
  if (!id.startsWith("pane-")) return;
  // Inspect the surfaces below the moving panel, including a detached Review workspace.
  const seen = new Set<Element>();
  for (const node of document.elementsFromPoint(x, y)) {
    const target = node.closest<HTMLElement>("[data-dock],[data-float]");
    if (!target || seen.has(target)) continue;
    seen.add(target);
    if (target.dataset.float === id || target.dataset.panel === id) continue;
    const r = target.getBoundingClientRect();
    if (target.dataset.dock) {
      return {
        edge: target.dataset.dock as Edge,
        label:
          "Group with " +
          target.querySelector(".dockTitle strong")?.textContent,
        box: { x: r.x, y: r.y, w: r.width, h: r.height },
      };
    }
    if (!target.dataset.float?.startsWith("pane-")) continue;
    // Pick the nearest adjoining side with enough space for a usable panel.
    const gap = 4,
      w = start?.w || 420,
      h = start?.h || 480;
    const options = [
      {
        side: "left",
        distance: x - r.left,
        x: Math.max(0, r.left - gap - w),
        y: r.top,
        w: Math.min(w, r.left - gap),
        h: r.height,
      },
      {
        side: "right",
        distance: r.right - x,
        x: r.right + gap,
        y: r.top,
        w: Math.min(w, innerWidth - r.right - gap),
        h: r.height,
      },
      {
        side: "above",
        distance: y - r.top,
        x: r.left,
        y: Math.max(0, r.top - gap - h),
        w: r.width,
        h: Math.min(h, r.top - gap),
      },
      {
        side: "below",
        distance: r.bottom - y,
        x: r.left,
        y: r.bottom + gap,
        w: r.width,
        h: Math.min(h, innerHeight - r.bottom - gap),
      },
    ]
      .filter((b) => b.w >= 300 && b.h >= 180)
      .sort((a, b) => a.distance - b.distance);
    if (options.length)
      return { box: constrain(options[0]), label: "Snap " + options[0].side };
  }
}
function load(key: string): Record<string, Place> {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    return Object.fromEntries(
      Object.entries(saved).filter(
        ([id, pos]: [string, any]) =>
          /^[a-z0-9-]+$/.test(id) &&
          [pos.x, pos.y, pos.w, pos.h].every(Number.isFinite),
      ),
    ) as Record<string, Place>;
  } catch {
    return {};
  }
}
// The child document is only a display surface. React and all project data stay in the opener.
function styles(child: Window) {
  const seen = new Set<string>();
  function sync() {
    for (const el of document.querySelectorAll<
      HTMLLinkElement | HTMLStyleElement
    >("link[rel=stylesheet],style")) {
      const id = el instanceof HTMLLinkElement ? el.href : el.textContent || "";
      if (seen.has(id)) continue;
      seen.add(id);
      child.document.head.append(el.cloneNode(true));
    }
  }
  sync();
  const observer = new MutationObserver(() => {
    try {
      sync();
    } catch {
      observer.disconnect();
    }
  });
  observer.observe(document.head, { childList: true });
  return () => observer.disconnect();
}
export function useFloating(key: string) {
  const [places, set] = useState(() => load(key));
  const windows = useRef(new Map<string, Window>());
  const [top, raise] = useState("");
  const [active, focus] = useState("");
  useEffect(() => {
    const activate = (e: Event) =>
      focus(
        (e.target as Element)?.closest?.<HTMLElement>("[data-float]")?.dataset
          .float || "",
      );
    document.addEventListener("pointerdown", activate, true);
    document.addEventListener("focusin", activate, true);
    return () => {
      document.removeEventListener("pointerdown", activate, true);
      document.removeEventListener("focusin", activate, true);
    };
  }, []);
  const [guide, indicate] = useState<Target>();
  const [snap, preview] = useState<Snap>();
  const [blocked, warn] = useState("");
  const [, refresh] = useState(0);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(places));
    } catch {}
  }, [places, key]);
  useEffect(() => {
    const resize = () => refresh((n) => n + 1);
    const cleanup = () => {
      const list = [...windows.current.values()];
      windows.current.clear();
      for (const win of list) win.close();
    };
    window.addEventListener("pagehide", cleanup);
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("pagehide", cleanup);
      window.removeEventListener("resize", resize);
      cleanup();
    };
  }, []);
  function update(id: string, patch: Partial<Place>) {
    set((old) => (old[id] ? { ...old, [id]: { ...old[id], ...patch } } : old));
  }
  function dock(id: string) {
    const win = windows.current.get(id);
    windows.current.delete(id);
    win?.close();
    set((old) => {
      const next = { ...old };
      delete next[id];
      return next;
    });
  }
  function open(
    id: string,
    external = false,
    x = innerWidth / 2,
    y = innerHeight / 3,
  ) {
    const win = windows.current.get(id);
    if (win && !win.closed) {
      win.focus();
      return;
    }
    const panel = id.startsWith("pane-");
    const w = panel ? 420 : Math.min(innerWidth * 0.8, 1160),
      h = panel ? 480 : innerHeight * 0.76;
    const box = places[id] || constrain({ x: x - w / 2, y: y - 22, w, h });
    if (external) {
      const s: Box = box.screen || {
        ...box,
        x: window.screenX + x - w / 2,
        y: window.screenY + y - 28,
      };
      const child = window.open(
        "",
        "_blank",
        `popup=yes,resizable=yes,width=${Math.round(s.w)},height=${Math.round(s.h)},left=${Math.round(s.x)},top=${Math.round(s.y)}`,
      );
      if (child) {
        windows.current.set(id, child);
        child.document.body.classList.add("reviewSatellite");
        const stop = styles(child);
        const remember = () => {
          try {
            if (child.closed) {
              end();
              return;
            }
            if (!child.innerWidth) return;
            const screen = {
              x: child.screenX,
              y: child.screenY,
              w: child.innerWidth,
              h: child.innerHeight,
            };
            set((old) =>
              old[id] &&
              JSON.stringify(old[id].screen) !== JSON.stringify(screen)
                ? { ...old, [id]: { ...old[id], screen } }
                : old,
            );
          } catch {
            end();
          }
        };
        const timer = setInterval(remember, 800);
        function end() {
          clearInterval(timer);
          stop();
          if (windows.current.get(id) === child) {
            windows.current.delete(id);
            refresh((n) => n + 1);
          }
        }
        child.addEventListener("pagehide", end, { once: true });
        child.addEventListener("resize", remember);
        for (const event of ["pointermove", "keydown"])
          child.addEventListener(event, () =>
            window.dispatchEvent(new Event("satelliteActive")),
          );
      } else warn(id);
    }
    raise(id);
    set((old) => ({ ...old, [id]: box }));
  }
  function drag(
    e: PointerEvent,
    id: string,
    onDock: Dock,
    bar = false,
    onFloat?: () => void,
  ) {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement,
      src = el.ownerDocument.defaultView!;
    const X = e.clientX,
      Y = e.clientY,
      start = places[id] && constrain(places[id]);
    let targetPanel: Snap | undefined;
    let moved = false,
      target: Target = "float",
      x = X,
      y = Y;
    const move = (ev: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - X, ev.clientY - Y) < 6) return;
      if (!moved) {
        moved = true;
        el.setPointerCapture(ev.pointerId);
      }
      x =
        src === window
          ? ev.clientX
          : ev.screenX - window.screenX - (window.outerWidth - innerWidth) / 2;
      y =
        src === window
          ? ev.clientY
          : ev.screenY - window.screenY - (window.outerHeight - innerHeight);
      const distances = [x, innerWidth - x, y, innerHeight - y],
        min = Math.min(...distances);
      target =
        min < 0
          ? "pop"
          : min < Math.min(95, innerWidth * 0.13, innerHeight * 0.16)
            ? sides[distances.indexOf(min)]
            : "float";
      targetPanel = ev.altKey ? undefined : panelTarget(id, x, y, start);
      if (targetPanel) target = targetPanel.edge || "float";
      preview(targetPanel);
      if (start && bar && src === window) {
        update(
          id,
          constrain({
            ...start,
            x: start.x + ev.clientX - X,
            y: start.y + ev.clientY - Y,
          }),
        );
      }
      indicate(target);
    };
    const cancel = () => {
      indicate(undefined);
      preview(undefined);
      src.removeEventListener("pointermove", move);
      src.removeEventListener("pointerup", finish);
      src.removeEventListener("pointercancel", cancel);
      src.removeEventListener("keydown", escape);
      src.removeEventListener("blur", cancel);
    };
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (start && bar) update(id, start);
        cancel();
      }
    }
    function finish() {
      cancel();
      if (!moved) return;
      const block = (event: Event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      src.addEventListener("click", block, true);
      setTimeout(() => src.removeEventListener("click", block, true), 0);
      if (targetPanel && !targetPanel.edge) {
        const box = targetPanel.box;
        dock(id);
        raise(id);
        set((old) => ({ ...old, [id]: box }));
        return;
      }
      if (target === "float" || target === "pop") {
        if (bar) {
          if (src === window && target === "pop") open(id, true, x, y);
          if (src !== window && target === "float") {
            dock(id);
            set((old) => ({
              ...old,
              [id]: { ...start, x: x - start.w / 2, y: y - 20 },
            }));
          }
        } else {
          onFloat?.();
          open(id, target === "pop", x, y);
        }
      } else {
        dock(id);
        onDock(target);
      }
    }
    src.addEventListener("pointermove", move);
    src.addEventListener("pointerup", finish);
    src.addEventListener("pointercancel", cancel);
    src.addEventListener("keydown", escape);
    src.addEventListener("blur", cancel);
  }
  const overlay =
    guide &&
    createPortal(
      <div className="floatGuide">
        {sides.map((side) => (
          <b key={side} className={side} data-target={side === guide}>
            Dock {side}
          </b>
        ))}
        {snap ? (
          <div
            className="snapTarget"
            style={{
              left: snap.box.x,
              top: snap.box.y,
              width: snap.box.w,
              height: snap.box.h,
            }}
          >
            <span>{snap.label}</span>
          </div>
        ) : (
          <span>
            {guide === "pop"
              ? "Open separate window"
              : guide === "float"
                ? "Float here · Drag outside for a window"
                : "Dock " + guide}{" "}
            · Esc to cancel
          </span>
        )}
      </div>,
      document.body,
    );
  return {
    places,
    active,
    open,
    dock,
    drag,
    update,
    raise,
    top,
    overlay,
    blocked,
    warn,
    windows: windows.current,
  };
}
export type Floats = ReturnType<typeof useFloating>;

// Retain a stable portal target when switching documents, including unsaved CAD edits.
export function WindowSlot({
  id,
  title,
  floats,
  onDock,
  children,
}: {
  id: string;
  title: string;
  floats: Floats;
  onDock: Dock;
  children: ReactNode;
}) {
  const place = floats.places[id],
    win = floats.windows.get(id);
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.style.display = "contents";
    return el;
  });
  const mount = useRef<HTMLDivElement>(null);
  const [max, zoom] = useState(false);
  useEffect(() => {
    if (!place) zoom(false);
  }, [!!place]);
  useLayoutEffect(() => {
    const target = mount.current!;
    target.append(host);

    return () => host.remove();
  }, [host, win, !!place]);
  useEffect(() => {
    if (win && !win.closed) win.document.title = title + " · ReviewDesk";
  }, [win, title]);
  const content = <div className="windowSlot" ref={mount} />;
  const body = createPortal(children, host);
  if (!place)
    return (
      <>
        {content}
        {body}
      </>
    );
  const { x, y, w, h } = constrain(place);
  function dock(edge?: Edge) {
    floats.dock(id);
    onDock(edge);
  }
  const frame = (
    <section
      className={"floatFrame workspaces" + (win ? " external" : "")}
      data-float={id}
      style={
        win || max
          ? { inset: 0, zIndex: 41 }
          : {
              left: x,
              top: y,
              width: w,
              height: h,
              zIndex: floats.top === id ? 42 : 40,
            }
      }
      onPointerDownCapture={() => floats.raise(id)}
    >
      <div
        className="floatBar"
        title="Drag to move or dock · Alt to skip panel snapping"
        onDoubleClick={(e) => {
          if (!win && !(e.target as Element).closest("button")) zoom(!max);
        }}
        onPointerDown={(e) => {
          if (!(e.target as Element).closest("button") && !max)
            floats.drag(e, id, onDock, true);
        }}
      >
        <GripVertical size={15} />
        <strong>{title}</strong>
        {sides.map((s) => {
          const Icon = docks[s];
          return (
            <button
              key={s}
              title={"Dock " + s}
              aria-label={"Dock " + s}
              onClick={() => dock(s)}
            >
              <Icon size={15} />
            </button>
          );
        })}
        <i />
        {!win && (
          <>
            <button
              title={max ? "Restore size" : "Maximize"}
              onClick={() => zoom(!max)}
            >
              {max ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button
              title="Open in separate window"
              aria-label="Open in separate window"
              onClick={() => {
                floats.warn("");
                floats.open(id, true);
              }}
            >
              <ExternalLink size={15} />
            </button>
          </>
        )}
        <button
          title="Return to tabs"
          aria-label="Return to tabs"
          onClick={() => dock()}
        >
          <PanelsTopLeft size={16} />
        </button>
      </div>
      {!win && floats.blocked === id && (
        <div role="alert">
          Allow pop-ups for ReviewDesk to use another monitor.
        </div>
      )}
      {content}
      {!win && !max && (
        <div
          className="floatResize"
          title="Resize floating window"
          onPointerDown={(e) => {
            const el = e.currentTarget;
            el.setPointerCapture(e.pointerId);
            el.dataset.x = String(e.clientX - w);
            el.dataset.y = String(e.clientY - h);
          }}
          onPointerMove={(e) => {
            const el = e.currentTarget;
            if (el.hasPointerCapture(e.pointerId))
              floats.update(
                id,
                constrain({
                  x,
                  y,
                  w: Math.min(innerWidth - x, e.clientX - Number(el.dataset.x)),
                  h: Math.min(
                    innerHeight - y,
                    e.clientY - Number(el.dataset.y),
                  ),
                }),
              );
          }}
        />
      )}
    </section>
  );
  return (
    <>
      {createPortal(frame, win?.document.body || document.body)}
      {body}
    </>
  );
}
export function FloatActions({
  id,
  floats,
  title,
}: {
  id: string;
  floats: Floats;
  title: string;
}) {
  return (
    <>
      <button
        title={"Float " + title}
        aria-label={"Float " + title}
        onClick={() => floats.open(id)}
      >
        <AppWindow size={15} />
        Float
      </button>
      <button
        title={"Pop out " + title}
        aria-label={"Pop out " + title}
        onClick={() => floats.open(id, true)}
      >
        <ExternalLink size={15} />
        New window
      </button>
    </>
  );
}
