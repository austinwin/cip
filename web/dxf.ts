import { type Entity, inks } from "./drawing";

// DXF coordinates are measured up from the lower left of the sheet.
// Keep exact model geometry for primitives. Flatten the symbol artwork only.
export function drawingDxf(svg: SVGSVGElement, entities: Entity[]) {
  const records: string[] = [];
  const push = (...args: (string | number)[]) =>
    records.push(
      ...args.map((x) =>
        typeof x === "number" ? String(Number(x.toFixed(6))) : x,
      ),
    );
  const start = (type: string, layer: string) => push(0, type, 8, layer);
  function line(layer: string, x: number, y: number, u: number, v: number) {
    if (x === u && y === v) return;
    start("LINE", layer);
    push(10, x, 20, 760 - y, 30, 0, 11, u, 21, 760 - v, 31, 0);
  }
  function text(
    layer: string,
    x: number,
    y: number,
    size: number,
    value: string,
    angle = 0,
    center = false,
  ) {
    if (!value) return;
    start("TEXT", layer);
    const clean = value
      .replace(/[\x00-\x1f]/g, " ")
      .replace(
        /[^\x20-\x7e]/g,
        (c) => "\\U+" + c.charCodeAt(0).toString(16).padStart(4, "0"),
      );
    push(10, x, 20, 760 - y, 30, 0, 40, size, 1, clean, 50, -angle);
    if (center) push(72, 1, 11, x, 21, 760 - y, 31, 0);
  }
  push(
    0,
    "SECTION",
    2,
    "HEADER",
    9,
    "$ACADVER",
    1,
    "AC1009",
    9,
    "$MEASUREMENT",
    70,
    1,
    9,
    "$INSUNITS",
    70,
    4,
    0,
    "ENDSEC",
  );
  const layers = ["0", ...Object.keys(inks)];
  push(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 70, layers.length);
  layers.forEach((name, i) =>
    push(0, "LAYER", 2, name, 70, 0, 62, [7, 5, 4, 8, 150][i], 6, "CONTINUOUS"),
  );
  push(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
  const byId = new Map(entities.map((e) => [e.id, e]));
  const root = svg.getScreenCTM()!.inverse();
  for (const g of svg.querySelectorAll<SVGGElement>("g[data-id]")) {
    const e = byId.get(g.dataset.id!);
    if (!e) continue;
    const { x, y, x2: u = x, y2: v = y, layer, kind } = e;
    if (kind === "circle") {
      start("CIRCLE", layer);
      push(10, x, 20, 760 - y, 30, 0, 40, Math.hypot(x - u, y - v));
    } else if (kind === "line") line(layer, x, y, u, v);
    else if (kind === "wire" || kind === "box") {
      if (kind === "box" || e.bend) {
        line(layer, x, y, u, y);
        line(layer, u, y, u, v);
      }
      if (kind === "box" || !e.bend) {
        line(layer, x, y, x, v);
        line(layer, x, v, u, v);
      }
    } else {
      for (const node of g.querySelectorAll<SVGPathElement | SVGTextElement>(
        "path,text",
      )) {
        if (node.closest("[data-guide]")) continue;
        const t = root.multiply(node.getScreenCTM()!);
        const at = (x: number, y: number) =>
          new DOMPoint(x, y).matrixTransform(t);
        if (node instanceof SVGTextElement) {
          const p = at(
            Number(node.getAttribute("x")),
            Number(node.getAttribute("y")),
          );
          text(
            layer,
            p.x,
            p.y,
            Number(node.getAttribute("font-size")) * 0.75,
            node.textContent || "",
            (Math.atan2(t.b, t.a) * 180) / Math.PI,
            node.getAttribute("text-anchor") === "middle",
          );
        } else {
          // Separate subpaths avoid spurious lines between disconnected contacts.
          for (const segment of (node.getAttribute("d") || "").split(/(?=M)/)) {
            const path = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "path",
            );
            path.setAttribute("d", segment);
            const length = path.getTotalLength();
            const count = Math.ceil(length / 0.6);
            let prev = at(0, 0);
            for (let i = 0; i <= count; i++) {
              const local = path.getPointAtLength((length * i) / (count || 1)),
                p = at(local.x, local.y);
              if (i && Math.hypot(p.x - prev.x, p.y - prev.y) < 1)
                line(layer, prev.x, prev.y, p.x, p.y);
              prev = p;
            }
          }
        }
      }
    }
  }
  push(0, "ENDSEC", 0, "EOF");
  return records.join("\r\n") + "\r\n";
}
