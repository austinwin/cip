import { useEffect, useRef, useState, useMemo } from "react";
import {
  getDocument,
  GlobalWorkerOptions,
  TextLayer,
  type PDFDocumentProxy,
  type PDFPageProxy,
  type PageViewport,
} from "pdfjs-dist";
import { InkShape, type Ink, type Stroke } from "./Ink";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { capturePoint, captureBox } from "../pdf-anchor.mjs";
import { type View, type Anchor, type Page, type Point, label } from "./types";
GlobalWorkerOptions.workerSrc = worker;
type Props = {
  base: string;
  view: View;
  page: Page;
  marks: (Anchor & { number?: number })[];
  tool: string;
  template?: Omit<Ink, "points" | "rotation">;
  strokes: Stroke[];
  onInk: (m: Ink) => void;
  onMark: (a: Anchor) => void;
  onPick: (a: Anchor) => void;
  active?: string;
  pan: (p: Point) => void;
  side: number;
};
function Tile({
  page,
  v,
  x,
  y,
}: {
  page: PDFPageProxy;
  v: PageViewport;
  x: number;
  y: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dpr = Math.min(devicePixelRatio, 2),
      canvas = document.createElement("canvas");
    const w = Math.min(768, v.width - x),
      h = Math.min(768, v.height - y);
    canvas.width = Math.ceil(w * dpr);
    canvas.height = Math.ceil(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ref.current!.replaceChildren(canvas);
    const task = page.render({
      canvas,
      viewport: v,
      transform: [dpr, 0, 0, dpr, -x * dpr, -y * dpr],
    });
    task.promise.catch((e) => {
      if (e.name !== "RenderingCancelledException") console.error(e);
    });
    return () => {
      task.cancel();
      canvas.remove();
    };
  }, [v, page, x, y]);
  return <div ref={ref} style={{ position: "absolute", left: x, top: y }} />;
}
export default function Paper({
  base,
  page,
  view,
  marks,
  tool,
  template,
  strokes,
  onInk,
  onMark,
  onPick,
  active,
  pan,
  side,
}: Props) {
  const box = useRef<HTMLDivElement>(null),
    text = useRef<HTMLDivElement>(null);
  const [sz, size] = useState([0, 0]),
    [scroll, scrolled] = useState([0, 0]),
    [doc, loaded] = useState<PDFDocumentProxy>(),
    [pdf, opened] = useState<PDFPageProxy>(),
    [error, fail] = useState("");
  const start = useRef<any>(null),
    [preview, draw] = useState<Point[]>([]);
  useEffect(() => {
    let live = true;
    fail("");
    loaded(undefined);
    opened(undefined);
    const task = getDocument({
      url: base + "/file/" + page.file_id,
      disableAutoFetch: true,
      disableStream: true,
      enableXfa: false,
    });
    task.promise
      .then((d) => live && loaded(d))
      .catch((e) => live && fail(e.message));
    return () => {
      live = false;
      void task.destroy();
    };
  }, [base, page.file_id]);
  useEffect(() => {
    let live = true;
    opened(undefined);
    draw([]);
    start.current = null;
    doc
      ?.getPage(page.page_no)
      .then((p) => live && opened(p))
      .catch((e) => live && fail(e.message));
    return () => {
      live = false;
    };
  }, [doc, page.page_no]);
  useEffect(() => {
    const ob = new ResizeObserver(([e]) =>
      size([e.contentRect.width, e.contentRect.height]),
    );
    ob.observe(box.current!);
    return () => ob.disconnect();
  }, []);
  const v = useMemo(() => {
    if (!pdf || !sz[0]) return;
    const rotation = (pdf.rotate + view.rotation) % 360,
      b = pdf.getViewport({ scale: 1, rotation });
    return pdf.getViewport({
      scale:
        Math.min((sz[0] - 44) / b.width, (sz[1] - 44) / b.height) * view.zoom,
      rotation,
    });
  }, [pdf, view.zoom, view.rotation, sz]);
  useEffect(() => {
    if (!v || !pdf || !text.current || tool !== "text") return;
    const container = text.current;
    container.replaceChildren();
    const layer = new TextLayer({
      container,
      viewport: v,
      textContentSource: pdf.streamTextContent(),
    });
    layer.render().catch(() => {});
    return () => layer.cancel();
  }, [pdf, v, tool]);
  useEffect(() => {
    if (!v) return;
    const a = view.focus?.geometry.points,
      xy =
        view.center ||
        (a && [
          a.reduce((n, p) => n + p[0], 0) / a.length,
          a.reduce((n, p) => n + p[1], 0) / a.length,
        ]);
    const [x, y] = xy
      ? v.convertToViewportPoint(xy[0], xy[1])
      : [v.width / 2, v.height / 2];
    box.current!.scrollTo(x - sz[0] / 2 + 22, y - sz[1] / 2 + 22);
  }, [v, view.focus, view.center]);
  useEffect(() => {
    draw([]);
    start.current = null;
  }, [tool]);
  const tiles: React.ReactNode[] = [];
  if (v && pdf)
    for (let y = 0; y < v.height; y += 768)
      for (let x = 0; x < v.width; x += 768) {
        if (
          x + 810 >= scroll[0] &&
          x < scroll[0] + sz[0] &&
          y + 810 >= scroll[1] &&
          y < scroll[1] + sz[1]
        )
          tiles.push(<Tile key={x + "-" + y} x={x} y={y} v={v} page={pdf} />);
      }
  function stroke(e, origin): Point[] {
    const p = capturePoint(
      e,
      e.currentTarget.getBoundingClientRect(),
      v,
    ) as Point;
    if (tool === "ink:pen" || tool === "ink:highlight") {
      const a: Point[] = origin.path;
      const last = a.at(-1)!;
      if (
        a.length < 12000 &&
        Math.hypot(p[0] - last[0], p[1] - last[1]) * v!.scale > 0.8
      )
        a.push(p);
      return [...a];
    }
    return ["ink:label", "ink:symbol"].includes(tool)
      ? [p]
      : [origin.path[0], p];
  }
  function capture(e, origin): Point[] {
    const r = e.currentTarget.getBoundingClientRect();
    if (tool === "box") return captureBox(origin, e, r, v);
    if (tool === "arrow")
      return [capturePoint(origin, r, v), capturePoint(e, r, v)];
    return [capturePoint(e, r, v)];
  }
  function mark(a: Anchor & { number?: number }, i: number) {
    if (!v || !a.geometry.points?.length || a.geometry.scope === "sheet")
      return;
    const pts = a.geometry.points.map(([x, y]) =>
      v.convertToViewportPoint(x, y),
    );
    const [x, y] = pts[0],
      selected = !!a.id && a.id === active,
      col = !a.id ? "#0d9977" : selected ? "#184fe3" : "#da6116";
    return (
      <g
        key={a.id || i}
        onPointerDown={(e) => {
          if (a.id && !template) {
            e.stopPropagation();
            onPick(a);
          }
        }}
        className={selected ? "pulse" : ""}
        style={{ cursor: "pointer" }}
        data-marker={a.number}
      >
        {a.geometry.shape === "box" && (
          <polygon
            points={pts.join(" ")}
            stroke={col}
            fill={col + "20"}
            strokeWidth={2.5}
          />
        )}
        {a.geometry.shape === "arrow" && (
          <polyline
            points={pts.join(" ")}
            stroke={col}
            strokeWidth={3}
            markerEnd={"url(#tip" + side + ")"}
          />
        )}
        {selected && <circle cx={x} cy={y} r={22} fill={col} opacity=".19" />}
        <circle
          cx={x}
          cy={y}
          r={14}
          fill={col}
          stroke="white"
          strokeWidth="2.2"
        />
        <text
          x={x}
          y={y + 4.5}
          textAnchor="middle"
          fill="white"
          fontSize="12"
          fontWeight="700"
        >
          {a.number || "+"}
        </text>
      </g>
    );
  }
  return (
    <div
      ref={box}
      className="surface"
      onScroll={(e) =>
        scrolled([e.currentTarget.scrollLeft, e.currentTarget.scrollTop])
      }
    >
      {error ? (
        <p>{error}</p>
      ) : v ? (
        <div
          style={
            {
              width: v.width,
              height: v.height,
              "--total-scale-factor": v.scale * v.userUnit,
              "--scale-factor": v.scale,
            } as React.CSSProperties
          }
          className="paper"
        >
          {tiles}
          {tool === "text" && <div ref={text} className="textLayer" />}
          <svg
            style={{
              cursor: tool === "pan" ? "grab" : "crosshair",
              pointerEvents: tool === "text" ? "none" : "auto",
            }}
            viewBox={"0 0 " + v.width + " " + v.height}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              start.current = {
                path: template
                  ? [
                      capturePoint(
                        e,
                        e.currentTarget.getBoundingClientRect(),
                        v,
                      ),
                    ]
                  : [],
                clientX: e.clientX,
                clientY: e.clientY,
                x: box.current!.scrollLeft,
                y: box.current!.scrollTop,
              };
            }}
            onPointerMove={(e) => {
              const o = start.current;
              if (!o) return;
              if (tool === "pan")
                box.current!.scrollTo(
                  o.x + o.clientX - e.clientX,
                  o.y + o.clientY - e.clientY,
                );
              else if (tool !== "point")
                try {
                  draw(template ? stroke(e, o) : capture(e, o));
                } catch {
                  draw([]);
                }
            }}
            onPointerCancel={() => {
              start.current = null;
              draw([]);
            }}
            onPointerUp={(e) => {
              const o = start.current;
              start.current = null;
              draw([]);
              if (!o) return;
              if (tool === "pan") {
                const b = box.current!,
                  r = e.currentTarget.getBoundingClientRect(),
                  br = b.getBoundingClientRect();
                pan(
                  v.convertToPdfPoint(
                    br.left + sz[0] / 2 - r.left,
                    br.top + sz[1] / 2 - r.top,
                  ) as Point,
                );
                return;
              }
              try {
                if (template) {
                  const points = stroke(e, o);
                  if (
                    points.length === 2 &&
                    points[0][0] === points[1][0] &&
                    points[0][1] === points[1][1]
                  )
                    return;
                  onInk({ ...template, rotation: v.rotation, points });
                  return;
                }
                const points = capture(e, o);
                onMark({
                  page_id: page.id,
                  file_id: page.file_id,
                  submission_id: view.submission_id,
                  kind: "pdf",
                  label: label(page),
                  geometry: {
                    shape: tool,
                    points,
                    space: "pdf-user",
                    rotation: view.rotation,
                  },
                });
              } catch {
                /* Outside page or empty rectangle. */
              }
            }}
          >
            <defs>
              <marker
                id={"tip" + side}
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L6,3 L0,6Z" fill="context-stroke" />
              </marker>
            </defs>
            {(strokes.length > 0 || (template && preview.length > 0)) && (
              <g
                pointerEvents="none"
                transform={"matrix(" + v.transform.join(" ") + ")"}
              >
                {strokes.map((m) => (
                  <g key={m.id} data-ink={m.geometry.kind}>
                    <InkShape mark={m.geometry} />
                  </g>
                ))}
                {template && preview.length > 0 && (
                  <InkShape
                    mark={{
                      ...template,
                      rotation: v.rotation,
                      points: preview,
                    }}
                  />
                )}
              </g>
            )}
            {marks.map(mark)}
            {!template &&
              preview.length > 0 &&
              mark(
                {
                  label: "",
                  submission_id: "",
                  geometry: { shape: tool, points: preview },
                },
                -1,
              )}
          </svg>
        </div>
      ) : (
        <p>Opening page…</p>
      )}
    </div>
  );
}
