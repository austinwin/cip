import { useRef, type PointerEvent } from "react";
import type { PageViewport } from "pdfjs-dist";
import { InkShape, type Stroke } from "./Ink";
import type { Point } from "./types";
import type { useMarkup } from "./Markup";

export type Editor = ReturnType<ReturnType<typeof useMarkup>["editor"]>;
type Gesture = { start: Point; points: Point[]; handle: number; id: number };
export function EditableInk({
  stroke,
  editor,
  v,
  tool,
}: {
  stroke: Stroke;
  editor: Editor;
  v: PageViewport;
  tool: string;
}) {
  const gesture = useRef<Gesture | null>(null);
  const selected = editor?.current?.original.id === stroke.id;
  const geometry = selected ? editor!.current!.draft : stroke.geometry;
  const enabled = editor?.allowed(stroke);
  const edit = enabled && tool === "edit";
  const pan = enabled && tool === "pan";
  const { points, kind } = geometry;
  const [x, y] = points[0],
    xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const minX = Math.min(...xs),
    minY = Math.min(...ys),
    maxX = Math.max(...xs),
    maxY = Math.max(...ys);
  const free = ["pen", "highlight"].includes(kind);
  const radius = 5 / v.scale;
  function point(e: PointerEvent<SVGGElement>): Point {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    return v.convertToPdfPoint(
      ((e.clientX - r.left) * v.width) / r.width,
      ((e.clientY - r.top) * v.height) / r.height,
    ) as Point;
  }
  function move(e: PointerEvent<SVGGElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId || !edit) return;
    const p = point(e),
      a = v.convertToPdfPoint(0, 0),
      b = v.convertToPdfPoint(v.width, v.height);
    if (g.handle === -2) {
      const scale = [0, 1].map((j) => {
        const vals = g.points.map((q) => q[j]),
          base = Math.min(...vals),
          dim = Math.max(...vals) - base;
        if (!dim) return { base, ratio: 1 };
        const position = Math.min(
          Math.max(a[j], b[j]),
          Math.max(base + 1, base + dim + p[j] - g.start[j]),
        );
        return { base, ratio: (position - base) / dim };
      });
      editor!.patch({
        points: g.points.map(
          (pt) =>
            pt.map(
              (u, j) => scale[j].base + (u - scale[j].base) * scale[j].ratio,
            ) as Point,
        ),
      });
      return;
    }
    const delta = [0, 1].map((j) => {
      const coords = g.points.map((q) => q[j]);
      const low = g.handle === -1 ? Math.min(...coords) : g.points[g.handle][j];
      const high =
        g.handle === -1 ? Math.max(...coords) : g.points[g.handle][j];
      return Math.max(
        Math.min(a[j], b[j]) - low,
        Math.min(Math.max(a[j], b[j]) - high, p[j] - g.start[j]),
      );
    });
    editor!.patch({
      points: g.points.map(([u, w], i) =>
        g.handle === -1 || i === g.handle
          ? [u + delta[0], w + delta[1]]
          : [u, w],
      ),
    });
  }
  return (
    <g
      data-ink={kind}
      data-selected={selected || undefined}
      style={{
        pointerEvents: edit || pan ? "visiblePainted" : "none",
        cursor: edit ? "move" : undefined,
      }}
      onDoubleClick={(e) => {
        if (pan) {
          e.stopPropagation();
          editor!.select(stroke);
        }
      }}
      onPointerDown={(e) => {
        if (!edit || e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        (
          e.currentTarget.ownerDocument.activeElement as HTMLElement | null
        )?.blur?.();
        editor!.select(stroke);
        e.currentTarget.setPointerCapture(e.pointerId);
        gesture.current = {
          start: point(e),
          points,
          handle: Number(
            (e.target as Element).getAttribute("data-handle") ?? -1,
          ),
          id: e.pointerId,
        };
      }}
      onPointerMove={move}
      onPointerUp={(e) => {
        if (gesture.current) {
          e.stopPropagation();
          gesture.current = null;
        }
      }}
      onLostPointerCapture={() => (gesture.current = null)}
    >
      {(edit || pan) && (
        <title>{edit ? "Drag to move" : "Double-click to edit"}</title>
      )}
      <InkShape mark={geometry} />
      {edit &&
        points.length > 1 &&
        (free || ["line", "leader", "callout", "dimension"].includes(kind) ? (
          <polyline
            points={points.join(" ")}
            stroke="transparent"
            strokeWidth={radius * 3}
            fill="none"
          />
        ) : (
          <rect
            x={minX}
            y={minY}
            width={maxX - minX}
            height={maxY - minY}
            fill="transparent"
          />
        ))}
      {selected && edit && (
        <g stroke="#086cbe" strokeWidth={1.6 / v.scale} fill="white">
          <rect
            x={minX - radius}
            y={minY - radius}
            width={maxX - minX + radius * 2}
            height={maxY - minY + radius * 2}
            fill="none"
            strokeDasharray={radius + " " + radius}
            pointerEvents="none"
          />
          {points.length === 1 ? (
            <circle cx={x} cy={y} r={radius} />
          ) : free ? (
            <circle
              cx={maxX}
              cy={maxY}
              r={radius}
              data-handle="-2"
              style={{ cursor: "nwse-resize" }}
            />
          ) : (
            points.map(([cx, cy], i) => (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={radius}
                data-handle={i}
                style={{ cursor: "crosshair" }}
              />
            ))
          )}
        </g>
      )}
    </g>
  );
}
