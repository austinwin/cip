import { useState } from "react";
import { api, label } from "./types";
export function Calibration({ base, view, data, run, bad }) {
  const [preview, update] = useState<any>();
  const files = data.files.filter(
    (f) =>
      f.submission_id === view.submission_id &&
      f.kind === "pdf" &&
      f.processing === "ready",
  );
  const pages = data.pages.filter((p) => files.some((f) => f.id === p.file_id));
  async function submit(e) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget)),
      pg = pages.find((p) => p.id === form.page);
    const d = {
      submission_id: view.submission_id,
      file_id: pg.file_id,
      page_id: pg.id,
      controls: String(form.controls)
        .trim()
        .split("\n")
        .map((s) => s.split(",").map(Number)),
      region: String(form.region).split(",").map(Number),
      tolerance: Number(form.tolerance),
      note: form.note,
      is_site_plan: true,
    };
    try {
      const fit = await api(base.slice(5) + "/calibration", d);
      update({ fit, d });
    } catch (e) {
      bad(e);
    }
  }
  return (
    <details className="calibration">
      <summary>Calibrate a site plan</summary>
      <form
        className="stack"
        onSubmit={submit}
        onChange={() => update(undefined)}
      >
        <select name="page" required>
          {pages.map((p) => (
            <option key={p.id} value={p.id}>
              {files.find((f) => f.id === p.file_id).slot} · {label(p)} · p.{" "}
              {p.page_no}
            </option>
          ))}
        </select>
        <small>
          Three survey controls and an independent fourth check. Enter one row
          per point in unrotated PDF units and WGS84.
        </small>
        <textarea
          required
          name="controls"
          placeholder="PDF X, PDF Y, longitude, latitude"
          rows={4}
        />
        <input
          required
          name="region"
          placeholder="Plan crop · left, bottom, right, top"
        />
        <input
          name="tolerance"
          required
          type="number"
          min="0.001"
          step="any"
          placeholder="Maximum check error (m)"
        />
        <input
          name="note"
          required
          placeholder="Control source and review reason"
        />
        <label>
          <input type="checkbox" required /> This region is a surveyed site
          plan.
        </label>
        <button className="outline">Calculate check error</button>
        {preview && (
          <>
            <b>Check error · {preview.fit.residual.toFixed(3)} m</b>
            <button
              type="button"
              disabled={!preview.fit.accepted}
              className="primary"
              onClick={() => {
                run({ ...preview.d, action: "calibrate" });
                update(undefined);
              }}
            >
              Approve overlay
            </button>
          </>
        )}
      </form>
    </details>
  );
}
export function Overlay({ record, base, scale, cx, cy }) {
  const {
    fit: {
      corners: [o, a, b],
      clip: [x, y, w, h],
    },
    page_id,
  } = record;
  const m = [
    (a[0] - o[0]) * scale,
    (o[1] - a[1]) * scale,
    (b[0] - o[0]) * scale,
    (o[1] - b[1]) * scale,
    400 + (o[0] - cx) * scale,
    300 + (cy - o[1]) * scale,
  ];
  return (
    <g opacity=".52" transform={"matrix(" + m.join(" ") + ")"}>
      <svg
        x={x}
        y={y}
        width={w}
        height={h}
        viewBox={[x, y, w, h].join(" ")}
        overflow="hidden"
      >
        <image
          width="1"
          height="1"
          preserveAspectRatio="none"
          href={base + "/thumb/" + page_id}
        />
      </svg>
    </g>
  );
}
export function Tiles({ base, name, cx, cy, scale }) {
  const z = Math.max(
      0,
      Math.min(21, Math.round(Math.log2((360 * scale) / 256))),
    ),
    n = 2 ** z,
    step = 360 / n,
    sz = step * scale;
  const nodes: React.ReactNode[] = [];
  for (
    let i = Math.floor((cx + 180 - 400 / scale) / step);
    i <= (cx + 180 + 400 / scale) / step;
    i++
  )
    for (
      let j = Math.floor((180 - cy - 300 / scale) / step);
      j <= (180 - cy + 300 / scale) / step;
      j++
    )
      if (i >= 0 && i < n && j >= 0 && j < n)
        nodes.push(
          <image
            key={i + "-" + j}
            x={400 + (i * step - 180 - cx) * scale}
            y={300 + (cy - 180 + j * step) * scale}
            width={sz + 0.25}
            height={sz + 0.25}
            href={
              base +
              "/tiles/" +
              encodeURIComponent(name) +
              "/" +
              z +
              "/" +
              i +
              "/" +
              j
            }
          />,
        );
  return <>{nodes}</>;
}
