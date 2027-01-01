import { Glyph, Shape, type Entity } from "./drawing";
import type { Point, Anchor } from "./types";

export type Ink = {
  kind: string;
  color: string;
  size: number;
  text: string;
  symbol: string;
  rotation: number;
  points: Point[];
  design_id?: string;
  design_version?: number;
  sheet?: { title: string; content: Entity[] };
};
export type Stroke = {
  id: string;
  submission_id?: string;
  page_id: string;
  author_id: string;
  display_name: string;
  geometry: Ink;
  version: number;
};
function scallops(x: number, y: number, w: number, h: number) {
  let path = "M" + x + " " + y;
  for (const [dx, dy] of [
    [w, 0],
    [0, h],
    [-w, 0],
    [0, -h],
  ]) {
    const count = Math.min(
      240,
      Math.max(1, Math.ceil(Math.hypot(dx, dy) / 14)),
    );
    const a = dx / count,
      b = dy / count;
    for (let i = 0; i < count; i++)
      path +=
        "q" + (a / 2 + b * 0.5) + " " + (b / 2 - a * 0.5) + " " + a + " " + b;
  }
  return path + "Z";
}
export function InkShape({ mark: m }: { mark: Ink }) {
  const { kind, color, size: s, rotation, points, text } = m;
  const [px, py] = points[0],
    rad = (rotation * Math.PI) / 180;
  const local = points.map(([u, v]) => [
    (u - px) * Math.cos(rad) + (v - py) * Math.sin(rad),
    (u - px) * Math.sin(rad) - (v - py) * Math.cos(rad),
  ]);
  const [x, y] = local.at(-1)!,
    w = Math.abs(x),
    h = Math.abs(y),
    l = Math.min(0, x),
    t = Math.min(0, y);
  const length = Math.hypot(x, y),
    angle = (Math.atan2(y, x) * 180) / Math.PI;
  const font = Math.max(6, s * 6);
  const label = (a: number, b: number) => (
    <text
      x={a}
      y={b}
      fill={color}
      fontFamily="Arial,sans-serif"
      stroke="white"
      strokeWidth={font * 0.23}
      paintOrder="stroke"
      fontSize={font}
      fontWeight={600}
    >
      {text}
    </text>
  );
  const arrow = (a: number, b: number, r: number) => (
    <path
      d="M0 0L-5 -2L-5 2Z"
      fill={color}
      stroke="none"
      transform={`translate(${a} ${b}) rotate(${r}) scale(${s})`}
    />
  );
  return (
    <g
      transform={`translate(${px} ${py}) scale(1 -1) rotate(${-rotation})`}
      color={color}
      fill="none"
      stroke={color}
      strokeWidth={s}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {["pen", "highlight"].includes(kind) &&
        (points.length === 1 ? (
          <circle r={s / 2} fill={color} />
        ) : (
          <polyline
            points={local.join(" ")}
            strokeWidth={kind === "highlight" ? s * 7 : s}
            opacity={kind === "highlight" ? 0.33 : 1}
          />
        ))}
      {kind === "rectangle" && <rect x={l} y={t} width={w} height={h} />}
      {kind === "ellipse" && (
        <ellipse cx={x / 2} cy={y / 2} rx={w / 2} ry={h / 2} />
      )}
      {kind === "cloud" && <path d={scallops(l, t, w, h)} />}
      {["line", "leader", "dimension", "callout"].includes(kind) && (
        <line x2={x} y2={y} />
      )}
      {kind === "leader" && arrow(x, y, angle)}
      {kind === "dimension" && (
        <g
          transform={`rotate(${angle > 90 || angle < -90 ? angle + 180 : angle})`}
        >
          {label(
            ((angle > 90 || angle < -90 ? -1 : 1) * length) / 2 -
              text.length * font * 0.26,
            -s * 2,
          )}
        </g>
      )}
      {kind === "dimension" && arrow(x, y, angle)}
      {["callout", "dimension"].includes(kind) && arrow(0, 0, angle + 180)}
      {kind === "callout" && (
        <>
          <line x1={x} y1={y} x2={x + font} y2={y} />
          {label(x + font + s * 2, y + font * 0.33)}
        </>
      )}
      {kind === "label" && label(0, 0)}
      {kind === "symbol" && (
        <g transform={"scale(" + s / 2 + ")"} stroke="currentColor">
          <Glyph id={m.symbol} />
        </g>
      )}
      {kind === "cad" && m.sheet && (
        <svg
          x={l}
          y={t}
          width={w}
          height={h}
          viewBox="-20 -20 1440 800"
          preserveAspectRatio="xMidYMid meet"
          strokeWidth="2.4"
          stroke="currentColor"
          fontFamily="Arial,sans-serif"
        >
          {m.sheet.content.map((e) => (
            <Shape key={e.id} e={e} />
          ))}
        </svg>
      )}
      {kind === "cad" && !m.sheet && (
        <rect x={l} y={t} width={w} height={h} strokeDasharray="6 4" />
      )}
    </g>
  );
}
export function PinShape({
  a,
  number,
  rotation,
}: {
  a: Anchor;
  number: number;
  rotation: number;
}) {
  const pts = a.geometry.points;
  if (!pts || a.geometry.scope === "sheet") return null;
  const [x, y] = pts[0];
  return (
    <g>
      {a.geometry.shape === "box" && (
        <polygon
          points={pts.join(" ")}
          fill="#d45516"
          fillOpacity=".12"
          stroke="#d45516"
          strokeWidth="2"
        />
      )}
      {a.geometry.shape === "arrow" && (
        <InkShape
          mark={{
            points: pts,
            rotation,
            kind: "leader",
            color: "#d45516",
            size: 2,
            text: "",
            symbol: "",
          }}
        />
      )}
      <g transform={`translate(${x} ${y}) scale(1 -1) rotate(${-rotation})`}>
        <circle r="12" fill="#c54e14" stroke="white" strokeWidth="1.5" />
        <text
          y="3.8"
          fill="white"
          textAnchor="middle"
          fontFamily="Arial"
          fontSize="10"
          fontWeight="700"
        >
          {number}
        </text>
      </g>
    </g>
  );
}
