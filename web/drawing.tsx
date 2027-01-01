import { uid } from "./types";
export type Point = { x: number; y: number };
export type Link = { id: string; port: number };
export const inks = {
  Power: "#153a69",
  Control: "#007d78",
  Geometry: "#51627a",
  Notes: "#305895",
};
export type Layer = keyof typeof inks;
export type Kind =
  "wire" | "line" | "circle" | "box" | "text" | "dimension" | "symbol";
export type Entity = Point & {
  id: string;
  kind: Kind;
  x2?: number;
  y2?: number;
  rotation: number;
  label: string;
  layer: Layer;
  symbol?: string;
  a?: Link;
  b?: Link;
  bend?: boolean;
};
export type Sheet = {
  id: string;
  title: string;
  version: number;
  entities: Entity[];
};
export type Device = {
  id: string;
  name: string;
  group: string;
  path: string;
  tag: string;
  ports: number[][];
};
const pair = [
    [0, -30],
    [0, 30],
  ],
  single = [[0, -30]],
  cross = [...pair, [-30, 0], [30, 0]];
const round = "M0 -18A18 18 0 1 1 0 18A18 18 0 1 1 0 -18Z";
const square = "M-20 -17H20V17H-20Z";
const top = "M0 -30V-18",
  bottom = "M0 18V30";
const leads = top + bottom;
const contacts = "M0 -30V-8M0 8V30M-8 -8H8M-8 8H8";
const sw =
  "M0 -30V-13M0 13V30M0 13L-12 -11M-2 -13a2 2 0 1 0 4 0a2 2 0 1 0 -4 0";
const devices: Device[] = [];
function add(
  group: string,
  entries: [string, string, string, string?, number[][]?][],
) {
  for (const [id, name, path, tag, ports] of entries)
    devices.push({
      id,
      name,
      group,
      path,
      tag: tag || "",
      ports: ports || pair,
    });
}
add("Power", [
  [
    "supply",
    "Utility",
    round + bottom + "M-11 0Q-6 -12 0 0T11 0",
    "",
    [[0, 30]],
  ],
  ["breaker", "Breaker", sw + "M-5 -18L5 -8M5 -18L-5 -8M-5 13H5"],
  ["disconnect", "Disconnect", sw],
  ["fuse", "Fuse", "M0 -30V30M-6 -16H6V16H-6Z"],
  [
    "xfmr",
    "Transformer",
    "M0 -30V-22M0 22V30M0 -22a13 13 0 1 1 0 26a13 13 0 1 1 0 -26M0 22a13 13 0 1 1 0 -26a13 13 0 1 1 0 26",
  ],
  [
    "bus",
    "Busbar",
    "M-30 -3H30V3H-30Z",
    "",
    [
      [-30, 0],
      [30, 0],
      [0, 0],
    ],
  ],
  ["node", "Junction", "M0 -4a4 4 0 1 1 0 8a4 4 0 1 1 0 -8", "", [[0, 0]]],
  ["earth", "Ground", "M0 -30V0M-19 0H19M-12 7H12M-5 14H5", "", single],
  ["generator", "Generator", round + bottom, "G", [[0, 30]]],
  [
    "ats",
    "Transfer switch",
    "M-15 -30V-12M15 -30V-12M0 30V12L-15 -12M-21 -12H-9M9 -12H21M-25 -20H25V20H-25Z",
    "",
    [
      [-15, -30],
      [15, -30],
      [0, 30],
    ],
  ],
  [
    "panel",
    "Panelboard",
    top + square + "M-13 -10H13M-13 0H13M-13 10H13M0 -10V10",
    "",
    single,
  ],
  [
    "battery",
    "Battery",
    "M0 -30V-9M-16 -9H16M-8 -3H8M-16 3H16M-8 9H8M0 9V30M11 -18H19M15 -22V-14",
  ],
  ["ups", "UPS", square + leads, "UPS"],
  ["spd", "Surge protector", square + top + "M2 -13L-7 2H5L-2 13", "", single],
  ["meter", "Power meter", round + leads, "kW"],
  [
    "ct",
    "Current transformer",
    "M0 -30V30M-14 0a14 10 0 1 0 28 0a14 10 0 1 0 -28 0M14 0H30",
    "",
    [...pair, [30, 0]],
  ],
]);
add("Motors & controls", [
  ["motor", "Motor", round + top, "M", single],
  ["pump", "Pump", round + top + "M-12 -13L17 0L-12 13Z", "", single],
  ["vfd", "Variable drive", square + leads, "VFD"],
  ["starter", "Motor starter", square + leads, "MS"],
  ["overload", "Overload", square + leads, "OL"],
  ["contactor", "Contactor", contacts + "M-13 -8V8M-16 0H-10"],
  ["relay", "Relay coil", square + leads, "K"],
  ["no", "NO contact", contacts],
  ["nc", "NC contact", contacts + "M-13 12L13 -12"],
  ["push", "Push button", contacts + "M-12 -13V13M-12 0H-22M-22 -9V9"],
  [
    "stop",
    "E-stop",
    contacts + "M-10 11L10 -11M-12 0H-19M-19 -13Q-32 0 -19 13Z",
  ],
  ["selector", "Selector", sw + "M-19 -6L-5 -18"],
  ["lamp", "Pilot light", round + leads + "M-13 -13L13 13M-13 13L13 -13"],
  ["plc", "PLC", square + leads + "M-30 0H-20M20 0H30", "PLC", cross],
  ["io", "Remote I/O", square + leads + "M-30 0H-20M20 0H30", "I/O", cross],
  [
    "terminal",
    "Terminal",
    "M0 -30V-8M0 8V30M0 -8a8 8 0 1 1 0 16a8 8 0 1 1 0 -16M-6 6L6 -6",
  ],
  [
    "light",
    "Luminaire",
    round + top + "M-12 12L12 -12M-12 -12L12 12",
    "",
    single,
  ],
  ["socket", "Receptacle", round + top + "M-6 -10V10M6 -10V10", "", single],
]);
add(
  "Instruments",
  ["LT", "LS", "PT", "PS", "FT", "FS", "TT", "AIT", "V", "A"].map((tag, j) => [
    tag,
    [
      "Level transmitter",
      "Level switch",
      "Pressure transmitter",
      "Pressure switch",
      "Flow transmitter",
      "Flow switch",
      "Temperature",
      "Analyzer",
      "Voltmeter",
      "Ammeter",
    ][j],
    round + leads,
    tag,
  ]),
);
add("Electronics", [
  ["r", "Resistor", "M0 -30V-19L8 -14L-8 -7L8 0L-8 7L8 14L0 19V30"],
  ["c", "Capacitor", "M0 -30V-5M-17 -5H17M-17 5H17M0 5V30"],
  ["l", "Inductor", "M0 -30V-20q18 5 0 10q18 5 0 10q18 5 0 10q18 5 0 10V30"],
  ["diode", "Diode", "M0 -30V-12M-12 -12H12L0 12Z M-12 12H12M0 12V30"],
  [
    "led",
    "LED",
    "M0 -30V-12M-12 -12H12L0 12Z M-12 12H12M0 12V30M13 0l10 -10h-6M23 -10v6M14 9l10 -10h-6M24 -1v6",
  ],
  ["dc", "DC source", round + leads + "M-5 -7H5M0 -12V-2M-5 8H5"],
]);
const lateral = [
  [-30, 0],
  [30, 0],
];
const channel = square + "M-30 0H-20M20 0H30";
add("Station controls", [
  [
    "hoa",
    "Hand off auto",
    round + "M-30 0H-18M18 0H30M-10 -9L0 0L9 -10M0 0V12",
    "",
    lateral,
  ],
  ["mcc", "Motor control center", square + leads, "MCC"],
  ["mvmcc", "MV controller", square + leads, "MV"],
  [
    "gfct",
    "Ground fault CT",
    "M0 -30V30M-19 0a19 14 0 1 0 38 0a19 14 0 1 0 -38 0M19 0H30M-12 -9H12",
    "",
    [...pair, [30, 0]],
  ],
  ["cpt", "Control transformer", square + leads, "CPT"],
  ["relay86", "Lockout relay", round + leads, "86"],
  ["protect", "Motor protection", channel, "MP", lateral],
  ["td", "Timer relay", round + leads, "TD"],
  ["fused", "Fused switch", "M0 -30V-20M0 -20L-13 -5M0 -4V30M-5 1H5V21H-5Z"],
  ["heater", "Space heater", square + leads + "M-14 9L-7 -9L0 9L7 -9L14 9"],
  ["oiler", "Oil level switch", round + "M-30 0H-18M18 0H30", "LS", lateral],
  ["solenoid", "Solenoid valve", channel, "SV", lateral],
  ["horn", "Alarm horn", "M-30 0H-12V-8H0L18 -19V19L0 8H-12V0", "", [[-30, 0]]],
  ["radio", "Radio", channel, "RF", lateral],
  ["aerial", "Antenna", "M0 30V-20M-19 -20L0 0L19 -20", "", [[0, 30]]],
  ["surge", "Data surge", channel, "SPD", lateral],
  ["di", "Digital input", channel, "DI", lateral],
  ["do", "Digital output", channel, "DO", lateral],
  ["ai", "Analog input", channel, "AI", lateral],
  ["ao", "Analog output", channel, "AO", lateral],
]);

export const library = devices;
const catalog = new Map(devices.map((d) => [d.id, d]));
export function Glyph({ id, rotation = 0 }: { id: string; rotation?: number }) {
  const d = catalog.get(id);
  return (
    <>
      <path
        d={d?.path || square}
        strokeWidth={id === "bus" ? 3 : 2.2}
        fill={id === "node" || id === "bus" ? "currentColor" : "none"}
      />
      {(d?.tag || !d) && (
        <text
          stroke="none"
          fill="currentColor"
          textAnchor="middle"
          transform={"rotate(" + -rotation + ")"}
          y={5}
          fontSize={d?.tag.length === 1 ? 17 : 14}
          fontWeight={650}
        >
          {d?.tag || "?"}
        </text>
      )}
    </>
  );
}
export const end = (e: Entity) => ({ x: e.x2 ?? e.x, y: e.y2 ?? e.y });
export function ports(e: Entity) {
  const a = (e.rotation * Math.PI) / 180;
  return (catalog.get(e.symbol || "")?.ports || []).map(([x, y], port) => ({
    x: e.x + Math.round(x * Math.cos(a) - y * Math.sin(a)),
    y: e.y + Math.round(y * Math.cos(a) + x * Math.sin(a)),
    link: { id: e.id, port },
  }));
}
export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y);
export function connected(list: Entity[]) {
  const nodes = new Map(
    list.filter((e) => e.kind === "symbol").map((e) => [e.id, ports(e)]),
  );
  return list.map((e) => {
    if (e.kind !== "wire") return e;
    const a = e.a && nodes.get(e.a.id)?.[e.a.port],
      b = e.b && nodes.get(e.b.id)?.[e.b.port];
    return {
      ...e,
      a: a?.link,
      b: b?.link,
      x: a?.x ?? e.x,
      y: a?.y ?? e.y,
      x2: b?.x ?? e.x2,
      y2: b?.y ?? e.y2,
    };
  });
}
export function Shape({ e }: { e: Entity }) {
  const { x, y, kind: k } = e,
    { x: x2, y: y2 } = end(e);
  const under =
    e.rotation % 180 ||
    catalog.get(e.symbol || "")?.ports.every((p) => p[1] === 0);
  const angle = "rotate(" + e.rotation + ")",
    len = distance(e, end(e));
  if (k === "text")
    return (
      <text
        x={x}
        y={y}
        transform={"rotate(" + e.rotation + " " + x + " " + y + ")"}
        stroke="none"
        fill="currentColor"
        fontSize={18}
        fontWeight={590}
      >
        {e.label}
      </text>
    );
  if (k === "symbol")
    return (
      <g transform={"translate(" + x + " " + y + ")"}>
        <g transform={angle}>
          <Glyph id={e.symbol!} rotation={e.rotation} />
        </g>
        <text
          stroke="none"
          fill="currentColor"
          fontSize={16}
          fontWeight={550}
          x={under ? 0 : 30}
          y={under ? 40 : 5}
          textAnchor={under ? "middle" : "start"}
        >
          {e.label}
        </text>
      </g>
    );
  if (k === "box")
    return (
      <rect
        x={Math.min(x, x2)}
        y={Math.min(y, y2)}
        width={Math.abs(x - x2)}
        height={Math.abs(y - y2)}
      />
    );
  if (k === "circle") return <circle cx={x} cy={y} r={len} />;
  if (k === "dimension")
    return (
      <g
        transform={
          "translate(" +
          x +
          " " +
          y +
          ") rotate(" +
          (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI +
          ")"
        }
      >
        <path
          d={
            "M0 -10V10M0 0H" +
            len +
            "m0 -10v20M-5 5L5 -5M" +
            (len - 5) +
            " 5l10 -10"
          }
        />
        <text
          x={len / 2}
          y={-8}
          textAnchor="middle"
          stroke="none"
          fill="currentColor"
          fontSize={16}
        >
          {+len.toFixed(2)} mm
        </text>
      </g>
    );
  return (
    <path
      d={
        "M" +
        x +
        " " +
        y +
        (k === "line"
          ? "L" + x2 + " " + y2
          : e.bend
            ? "H" + x2 + "V" + y2
            : "V" + y2 + "H" + x2)
      }
    />
  );
}
export const blank = (): Sheet => ({
  id: uid(),
  version: 0,
  title: "Untitled drawing",
  entities: [],
});
export function sample(): Sheet {
  const entities: Entity[] = [];
  function make(
    kind: Kind,
    x: number,
    y: number,
    label = "",
    symbol?: string,
    layer: Layer = "Power",
  ) {
    const e = { id: uid(), kind, x, y, label, symbol, rotation: 0, layer };
    entities.push(e);
    return e;
  }
  function wire(a: Entity, b: Entity, i = 1, j = 0) {
    entities.push({ ...makeLink(a, i, b, j) });
  }
  function makeLink(a: Entity, i: number, b: Entity, j: number): Entity {
    return {
      id: uid(),
      kind: "wire",
      layer: "Power",
      label: "",
      rotation: 0,
      x: 0,
      y: 0,
      x2: 0,
      y2: 0,
      a: { id: a.id, port: i },
      b: { id: b.id, port: j },
    };
  }
  const src = make("symbol", 500, 100, "Supply", "supply");
  const main = make("symbol", 500, 180, "Main", "breaker");
  wire(src, main, 0);
  const taps = [180, 500, 820, 1120].map((x) =>
    make("symbol", x, 250, "", "node"),
  );
  wire(main, taps[1]);
  for (let i = 1; i < taps.length; i++) wire(taps[i - 1], taps[i], 0);
  ["Pump A", "Pump B", "Controls", "Auxiliary"].forEach((label, i) => {
    const x = taps[i].x;
    const cb = make("symbol", x, 330, "CB-0" + (i + 1), "breaker");
    const middle = make(
      "symbol",
      x,
      440,
      i < 2 ? "Drive 0" + (i + 1) : i === 2 ? "Control UPS" : "Transformer",
      i < 2 ? "vfd" : i === 2 ? "ups" : "xfmr",
    );
    const load = make(
      "symbol",
      x,
      550,
      label,
      i < 2 ? "motor" : i === 2 ? "plc" : "panel",
    );
    wire(taps[i], cb, 0);
    wire(cb, middle);
    wire(middle, load);
  });
  make("text", 70, 70, "01    /    POWER DISTRIBUTION", undefined, "Notes");
  make(
    "text",
    70,
    680,
    "PUMP STATION     ·     SINGLE-LINE STUDY",
    undefined,
    "Notes",
  );
  make("text", 920, 680, "CONCEPT ONLY     /     E-01", undefined, "Notes");
  entities.push({
    id: uid(),
    kind: "line",
    rotation: 0,
    label: "",
    x: 70,
    y: 630,
    x2: 1330,
    y2: 630,
    layer: "Geometry",
  });
  return {
    ...blank(),
    title: "Pump station · Single-line study",
    entities: connected(entities),
  };
}

export function controlStudy(): Sheet {
  const entities: Entity[] = [];
  const note = (x: number, y: number, label: string) =>
    entities.push({
      id: uid(),
      kind: "text",
      label,
      x,
      y,
      rotation: 0,
      layer: "Notes",
    });
  function node(
    x: number,
    y: number,
    symbol: string,
    label: string,
    rotation = 0,
  ): Entity {
    const e: Entity = {
      id: uid(),
      kind: "symbol",
      x,
      y,
      symbol,
      label,
      rotation,
      layer: "Control",
    };
    entities.push(e);
    return e;
  }
  note(80, 90, "02    /    PUMP CONTROLS");
  note(970, 90, "SIGNAL MAP     ·     CONCEPT ONLY");
  note(120, 170, "FIELD STATUS");
  note(470, 170, "PLC INPUTS");
  note(800, 170, "PLC OUTPUTS");
  note(1120, 170, "DEVICES");
  const rows: [string, string, string, string, number][] = [
    ["hoa", "Local mode", "di", "DI-01", 0],
    ["oiler", "Oil level", "di", "DI-02", 0],
    ["protect", "Motor alarm", "di", "DI-03", 0],
    ["FT", "Flow signal", "ai", "AI-01", 90],
  ];
  const outputs: [string, string, string, string, number][] = [
    ["do", "DO-01", "relay", "Request relay", 90],
    ["do", "DO-02", "solenoid", "Oiler valve", 0],
    ["do", "DO-03", "horn", "Annunciator", 0],
    ["ao", "AO-01", "meter", "Indicator", 90],
  ];
  function link(a: Entity, b: Entity) {
    const l = ports(a).sort((a, b) => b.x - a.x)[0],
      r = ports(b).sort((a, b) => a.x - b.x)[0];
    entities.push({
      id: uid(),
      kind: "wire",
      a: l.link,
      b: r.link,
      x: l.x,
      x2: r.x,
      y: l.y,
      y2: r.y,
      rotation: 0,
      label: "",
      layer: "Control",
    });
  }
  rows.forEach(([sym, label, kind, ch, rotation], i) => {
    const y = 250 + i * 110;
    link(node(170, y, sym, label, rotation), node(520, y, kind, ch));
    const [s, n, t, l, r] = outputs[i];
    link(node(860, y, s, n), node(1180, y, t, l, r));
  });
  entities.push({
    kind: "line",
    x: 690,
    y: 130,
    x2: 690,
    y2: 650,
    rotation: 0,
    label: "",
    id: uid(),
    layer: "Geometry",
  });
  note(80, 690, "FUNCTIONAL GROUPS     /     NO TERMINAL ASSIGNMENTS");
  return { ...blank(), title: "Pump controls · I/O study", entities };
}

export function schedule(entities: Entity[]) {
  const index = new Map(entities.map((e) => [e.id, e]));
  return entities
    .filter(
      (e) =>
        e.kind === "symbol" && ["ai", "ao", "di", "do"].includes(e.symbol!),
    )
    .map((e) => {
      const lines = entities.filter(
        (w) => w.kind === "wire" && (w.a?.id === e.id || w.b?.id === e.id),
      );
      const devices = lines
        .map((w) => index.get((w.a?.id === e.id ? w.b?.id : w.a?.id) || ""))
        .filter(Boolean);
      return {
        id: e.id,
        channel: e.label || "Unlabeled",
        type: e.symbol!.toUpperCase(),
        device:
          devices
            .map((d) => d!.label || catalog.get(d!.symbol!)?.name || "Device")
            .join(", ") || "Unlinked",
      };
    });
}
