import { useState, useEffect, useRef } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { type Anchor } from "./types";
export default function Spatial(props: any) {
  return props.view.kind === "map" ? <Site {...props} /> : <Model {...props} />;
}
import { Calibration, Overlay, Tiles } from "./Calibration";
const sites = {
  "Demo intake": [0.003, 0.002],
  "Demo station": [0, 0],
  "Demo gate": [-0.004, -0.002],
};
function Site({ base, view, marks, mark, pick, internal, data, pm, run, bad }) {
  const pan = useRef<{ x: number; y: number; center: number[] } | null>(null);
  const [remote, setRemote] = useState<string[]>([]),
    [overlay, show] = useState("");
  const overlays = data.overlays
    .map((r) => r.changes)
    .filter((r) => r.submission_id === view.submission_id);
  const record = overlays.find((r) => r.page_id === overlay);
  const project = (y: number) =>
    (180 / Math.PI) *
    Math.asinh(Math.tan((Math.max(-85, Math.min(85, y)) * Math.PI) / 180));
  const latitude = (v: number) =>
    (180 / Math.PI) * Math.atan(Math.sinh((v * Math.PI) / 180));
  const [xy, move] = useState<number[]>(
      view.focus?.geometry.coordinates || [0, 0],
    ),
    [scale, zoom] = useState(20000),
    [target, set] = useState<number[]>(xy);
  const x = (p) => 400 + (p[0] - xy[0]) * scale,
    y = (p) => 300 - (project(p[1]) - project(xy[1])) * scale;
  useEffect(() => {
    if (view.focus) {
      move(view.focus.geometry.coordinates);
      set(view.focus.geometry.coordinates);
    }
  }, [view.focus]);
  return (
    <div className="spatial">
      <div className="row">
        <select
          onChange={(e) => {
            const p = sites[e.target.value];
            move(p);
            set(p);
          }}
          defaultValue=""
        >
          <option disabled value="">
            Find demo site
          </option>
          {Object.keys(sites).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button
          title="Zoom in on map"
          onClick={() => zoom(Math.min(1280000, scale * 2))}
        >
          +
        </button>
        <button
          title="Zoom out on map"
          onClick={() => zoom(Math.max(5, scale / 2))}
        >
          −
        </button>
      </div>
      {Object.keys(data.layers).map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={remote.includes(k)}
            onChange={(e) =>
              setRemote(
                e.target.checked
                  ? [...remote, k]
                  : remote.filter((r) => r !== k),
              )
            }
          />
          {k} · {data.layers[k]}
        </label>
      ))}
      {pm && <Calibration {...{ base, view, data, run, bad }} />}
      {overlays.length > 0 && (
        <select value={overlay} onChange={(e) => show(e.target.value)}>
          <option value="">No plan preview</option>
          {overlays.map((r) => (
            <option key={r.page_id} value={r.page_id}>
              {r.note} · {r.fit.residual.toFixed(2)} m
            </option>
          ))}
        </select>
      )}
      <svg
        viewBox="0 0 800 600"
        onPointerDown={(e) => {
          if (e.button !== 1) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          pan.current = { x: e.clientX, y: e.clientY, center: xy };
        }}
        onPointerMove={(e) => {
          const start = pan.current;
          if (!start) return;
          const factor = e.currentTarget.getScreenCTM()!.a * scale;
          move([
            start.center[0] - (e.clientX - start.x) / factor,
            latitude(project(start.center[1]) + (e.clientY - start.y) / factor),
          ]);
        }}
        onLostPointerCapture={() => (pan.current = null)}
        onAuxClick={(e) => {
          if (e.button === 1) e.preventDefault();
        }}
        onWheel={(e) => {
          if (!e.deltaY) return;
          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            e.currentTarget.getScreenCTM()!.inverse(),
          );
          const next = Math.max(
            5,
            Math.min(
              1280000,
              scale *
                Math.exp(-Math.max(-220, Math.min(220, e.deltaY)) * 0.002),
            ),
          );
          const delta = 1 / scale - 1 / next;
          move([
            xy[0] + (p.x - 400) * delta,
            latitude(project(xy[1]) - (p.y - 300) * delta),
          ]);
          zoom(next);
        }}
        style={{ background: "#e4ede6", width: "100%", flex: 1, minHeight: 0 }}
        onClick={(e) => {
          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            e.currentTarget.getScreenCTM()!.inverse(),
          );
          set([
            xy[0] + (p.x - 400) / scale,
            latitude(project(xy[1]) - (p.y - 300) / scale),
          ]);
        }}
      >
        {!remote.length && (
          <g
            transform={
              "translate(" +
              x([0, 0]) +
              " " +
              y([0, 0]) +
              ") scale(" +
              scale / 20000 +
              ")"
            }
          >
            <path
              d="M-390 -250Q-200 -124 -240 60T-10 410"
              stroke="#97ceed"
              strokeWidth="66"
              fill="none"
            />
            <path
              d="M-380 240L-80 40 0 0 220 -240M-80 40L280 180"
              fill="none"
              stroke="white"
              strokeWidth="18"
            />
            <rect x="10" y="15" width="90" height="64" fill="#b5c2c5" />
          </g>
        )}
        {remote.map((name) => (
          <Tiles
            key={name}
            {...{ base, name, scale, cx: xy[0], cy: project(xy[1]) }}
          />
        ))}
        {record && (
          <Overlay
            {...{ record, base, scale, cx: xy[0], cy: project(xy[1]) }}
          />
        )}
        {!remote.length &&
          Object.entries(sites).map(([k, p]) => (
            <text key={k} x={x(p) + 9} y={y(p) - 16} fontSize={18}>
              {k}
            </text>
          ))}
        {marks.map((a, j) => (
          <g
            key={j}
            onClick={(e) => {
              e.stopPropagation();
              if (a.id) pick(a);
            }}
          >
            <circle
              cx={x(a.geometry.coordinates)}
              cy={y(a.geometry.coordinates)}
              fill="#245bd5"
              r={17}
            />
            <text
              x={x(a.geometry.coordinates)}
              y={y(a.geometry.coordinates) + 5}
              fill="white"
              textAnchor="middle"
            >
              {a.number}
            </text>
          </g>
        ))}
        <circle
          cx={x(target)}
          cy={y(target)}
          fill="none"
          stroke="#da6116"
          strokeWidth={3}
          r={21}
        />
      </svg>
      <small>
        {remote.length ? "Approved tiles" : "Synthetic layer"} · WGS84
        longitude, latitude
      </small>
      <div className="row">
        {target.map((n, j) => (
          <input
            key={j}
            type="number"
            step="any"
            value={n}
            onChange={(e) =>
              set(target.map((v, i) => (i === j ? Number(e.target.value) : v)))
            }
          />
        ))}
        <button onClick={() => move(target)}>Center</button>
        {internal && (
          <button
            onClick={() =>
              mark({
                kind: "map",
                submission_id: view.submission_id,
                label: "Site pin",
                geometry: {
                  coordinates: target,
                  type: "Point",
                  source: "manual",
                },
              })
            }
          >
            Add pin
          </button>
        )}
      </div>
    </div>
  );
}
function Model({ base, view, internal, mark, marks, pick }) {
  const ref = useRef<HTMLDivElement>(null),
    [hit, select] = useState<Anchor>(),
    [error, fail] = useState("");
  useEffect(() => {
    const el = ref.current!,
      camera = new T.PerspectiveCamera(45, 1, 0.001, 1000000),
      scene = new T.Scene();
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true });
    } catch {
      fail("WebGL is unavailable.");
      return;
    }
    const canvas = renderer.domElement;
    el.appendChild(canvas);
    renderer.setClearColor(0xe6ecf2);
    const controls = new OrbitControls(camera, canvas),
      light = new T.DirectionalLight(0xffffff, 2);
    controls.mouseButtons.MIDDLE = T.MOUSE.PAN;
    light.position.set(3, 6, 4);
    scene.add(light, new T.HemisphereLight(0xffffff, 0x888888, 2));
    let active = true;
    const resize = new ResizeObserver(() => {
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    });
    resize.observe(el);
    const manager = new T.LoadingManager(),
      url = base + "/file/" + view.file_id;
    manager.setURLModifier((s) => {
      if (s === url || s.startsWith("blob:")) return s;
      throw Error("External resource blocked");
    });
    new GLTFLoader(manager).load(
      url,
      (g) => {
        if (!active) return;
        const model = g.scene;
        scene.add(model);
        const bounds = new T.Box3().setFromObject(model),
          size = bounds.getSize(new T.Vector3()).length();
        const a = view.focus?.geometry;
        if (a) {
          camera.position.fromArray(a.camera);
          controls.target.fromArray(a.target);
        } else {
          bounds.getCenter(controls.target);
          camera.position.copy(controls.target).addScalar(size);
        }
        function key(obj: T.Object3D) {
          let k = "";
          while (obj.parent && obj !== model) {
            k = "/" + obj.parent.children.indexOf(obj) + k;
            obj = obj.parent;
          }
          return k;
        }
        model.traverse((obj) => {
          if (obj instanceof T.Mesh)
            for (const m of marks.filter(
              (m) => m.geometry.object === key(obj),
            )) {
              const dot = new T.Mesh(
                new T.SphereGeometry(size * 0.012),
                new T.MeshBasicMaterial({ color: 0x255cda }),
              );
              dot.position.copy(
                obj.localToWorld(new T.Vector3().fromArray(m.geometry.local)),
              );
              scene.add(dot);
            }
        });
        canvas.ondblclick = (e) => {
          const r = canvas.getBoundingClientRect(),
            ray = new T.Raycaster();
          ray.setFromCamera(
            new T.Vector2(
              (2 * (e.clientX - r.left)) / r.width - 1,
              1 - (2 * (e.clientY - r.top)) / r.height,
            ),
            camera,
          );
          const h = ray.intersectObject(model, true)[0];
          if (h)
            select({
              submission_id: view.submission_id,
              file_id: view.file_id,
              label: h.object.name || "Model detail",
              kind: "model",
              geometry: {
                object: key(h.object),
                local: h.object.worldToLocal(h.point).toArray(),
                camera: camera.position.toArray(),
                target: controls.target.toArray(),
              },
            });
        };
        controls.update();
        renderer.setAnimationLoop(() => renderer.render(scene, camera));
      },
      undefined,
      () => fail("Unable to open this model."),
    );
    return () => {
      active = false;
      resize.disconnect();
      controls.dispose();
      renderer.setAnimationLoop(null);
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          for (const m of [o.material].flat()) m.dispose();
        }
      });
      renderer.dispose();
      canvas.remove();
    };
  }, [view.file_id, view.focus, base, marks.map((m) => m.id).join()]);
  return (
    <div className="spatial">
      <small>{error || "Orbit to inspect · Double-click a surface"}</small>
      <div ref={ref} style={{ flex: 1, minHeight: 0, overflow: "hidden" }} />
      <div className="row">
        {marks
          .filter((m) => m.id)
          .map((m) => (
            <button key={m.id} onClick={() => pick(m)}>
              #{m.number}
            </button>
          ))}
        {hit && internal && (
          <button onClick={() => mark(hit)}>Add {hit.label}</button>
        )}
      </div>
    </div>
  );
}
