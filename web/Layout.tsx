import { useState, useEffect, useRef } from "react";
import {
  PanelsTopLeft,
  ArrowLeftRight,
  ArrowUpDown,
  RotateCcw,
  Maximize2,
  Undo2,
} from "lucide-react";
import "./layout.css";

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(v, max));
export function useLayout(key: string, cad = false, dual = false) {
  const compact = () => dual || innerWidth <= 980;
  if (dual) key += ":split";
  const defaults = () => ({
    left: !compact(),
    right: !compact(),
    register: !dual && !cad && innerHeight >= 795,
    flip: false,
    top: false,
    width: 0,
    detail: 0,
    height: 0,
  });
  const load = (): ReturnType<typeof defaults> => {
    try {
      return {
        ...defaults(),
        ...JSON.parse(
          localStorage.getItem(key + (compact() ? ":mobile" : "")) || "{}",
        ),
      };
    } catch {
      return defaults();
    }
  };
  const [layout, put] = useState(load);
  const [viewport, size] = useState([innerWidth, innerHeight]);
  const before = useRef<typeof layout | null>(null);
  useEffect(() => {
    let small = compact();
    before.current = null;
    put(load());
    const adapt = () => {
      size([innerWidth, innerHeight]);
      if (small !== compact()) {
        small = compact();
        before.current = null;
        put(load());
      }
    };
    window.addEventListener("resize", adapt);
    return () => window.removeEventListener("resize", adapt);
  }, [key]);
  const change = (partial: Partial<typeof layout>) => {
    put((old) => {
      const next = { ...old, ...partial };
      if (compact() && partial.left) next.right = false;
      if (compact() && partial.right) next.left = false;
      try {
        localStorage.setItem(
          key + (compact() ? ":mobile" : ""),
          JSON.stringify(next),
        );
      } catch {}
      return next;
    });
  };
  const [vw, vh] = viewport;
  const { left, right, register, top, flip } = layout;
  const tree = (v: boolean) => change({ left: v }),
    thread = (v: boolean) => change({ right: v }),
    table = (v: boolean) => change({ register: v });
  const narrow = compact();
  const cap = vw - (cad ? 390 : 365);
  const width = clamp(
    layout.width || clamp(Math.round(vw * 0.174), 238, 310),
    222,
    Math.min(520, cap - (right ? 290 : 0)),
  );
  const detail = clamp(
    layout.detail || clamp(Math.round(vw * 0.23), 316, 395),
    290,
    Math.min(620, cap - (left ? width : 0)),
  );
  const height = clamp(
    layout.height || clamp(Math.round(vh * 0.17), 125, 226),
    90,
    vh - 400,
  );
  const style = {
    "--left-size": width + "px",
    "--right-size": detail + "px",
    "--grid-size": height + "px",
  } as React.CSSProperties;
  const classes = (flip ? " swapped" : "") + (top ? " above" : "");
  function grip(field: "width" | "detail" | "height") {
    const vertical = field !== "height";
    const reverse = vertical ? (field === "detail") !== flip : !top;
    const value = { width, detail, height }[field];
    const name = {
      width: cad ? "symbols" : "documents",
      detail: cad ? "properties" : "issue details",
      height: "issue register",
    }[field];
    const min = { width: 222, detail: 290, height: 90 }[field],
      max = {
        width: Math.min(520, cap - (right ? detail : 0)),
        detail: Math.min(620, cap - (left ? width : 0)),
        height: vh - 400,
      }[field];
    const move = (delta: number) =>
      change({ [field]: clamp(value + (reverse ? -delta : delta), min, max) });
    return (
      <div
        className={"grip " + field}
        role="separator"
        aria-orientation={vertical ? "vertical" : "horizontal"}
        tabIndex={0}
        aria-label={"Resize " + name}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={Math.max(min, max)}
        title="Drag to resize · Double-click to reset"
        onDoubleClick={() => change({ [field]: 0 })}
        onKeyDown={(e) => {
          const keys = vertical
            ? ["ArrowLeft", "ArrowRight"]
            : ["ArrowUp", "ArrowDown"];
          if (keys.includes(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            move(e.key === keys[0] ? -16 : 16);
          } else if (e.key === "Home") change({ [field]: 0 });
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.dataset.origin = String(
            (vertical ? e.clientX : e.clientY) - (reverse ? -value : value),
          );
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            move(
              (vertical ? e.clientX : e.clientY) -
                Number(e.currentTarget.dataset.origin) -
                (reverse ? -value : value),
            );
        }}
      />
    );
  }
  const menu = (
    <details
      className="layoutMenu"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node))
          e.currentTarget.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.currentTarget.open = false;
      }}
    >
      <summary title="Workspace layout" aria-label="Workspace layout">
        <PanelsTopLeft size={17} />
        <span>Layout</span>
      </summary>
      <div>
        <strong>Panels</strong>
        {(
          [
            ["left", cad ? "Symbols" : "Documents"],
            ["right", cad ? "Properties" : "Issue details"],
            ...(!cad ? [["register", "Issue register"]] : []),
          ] as [keyof typeof layout, string][]
        ).map(([field, name]) => (
          <label key={field}>
            <input
              type="checkbox"
              checked={!!layout[field]}
              onChange={(e) => change({ [field]: e.target.checked })}
            />
            {name}
          </label>
        ))}
        <hr />
        {!narrow && (
          <button onClick={() => change({ flip: !flip })}>
            <ArrowLeftRight size={16} />
            Swap sides
          </button>
        )}
        {!cad && (
          <button onClick={() => change({ top: !top })}>
            <ArrowUpDown size={16} />
            Move register {top ? "below" : "above"}
          </button>
        )}
        <button
          onClick={(e) => {
            if (before.current) {
              change(before.current);
              before.current = null;
            } else {
              before.current = layout;
              change({ left: false, right: false, register: false });
            }
            e.currentTarget.closest("details")!.open = false;
          }}
        >
          {before.current ? (
            <>
              <Undo2 size={16} />
              Restore panels
            </>
          ) : (
            <>
              <Maximize2 size={16} />
              Focus on drawing
            </>
          )}
        </button>
        <button
          onClick={(e) => {
            before.current = null;
            change(defaults());
            e.currentTarget.closest("details")!.open = false;
          }}
        >
          <RotateCcw size={16} />
          Reset layout
        </button>
      </div>
    </details>
  );
  return {
    left,
    right,
    tree,
    thread,
    table,
    register,
    grip,
    classes,
    style,
    menu,
    flip,
    narrow,
  };
}
