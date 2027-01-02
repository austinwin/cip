import { useRef, useState, useEffect } from "react";
import type { Floats } from "./Floating";
import { Plus, X, RotateCcw, ExternalLink } from "lucide-react";
import { uid, label, type View, type Workspace } from "./types";
type Instance = { key: string; view: View; back: View[]; next: View[] };
type Group = {
  floating?: string;
  at: number;
  items: Instance[];
  closed: Instance[];
};
const instance = (view: View): Instance => ({
  key: uid(),
  view,
  back: [],
  next: [],
});
const group = (view: View): Group => ({
  at: 0,
  items: [instance(view)],
  closed: [],
});
export function useDocuments(storage: string, floats: Floats) {
  const rotationKey = (v: View) =>
    storage + ":rotation:" + v.submission_id + ":" + v.page_id;
  function rotation(v: View) {
    try {
      const angle = localStorage.getItem(rotationKey(v));
      if (angle && ["0", "90", "180", "270"].includes(angle))
        return Number(angle);
    } catch {}
  }
  const orient = (v: View) => ({ ...v, rotation: rotation(v) ?? v.rotation });
  function remember(v: View, reset = false) {
    if (reset) localStorage.removeItem(rotationKey(v));
    else localStorage.setItem(rotationKey(v), String(v.rotation));
    set((gs) =>
      gs.map((g) => ({
        ...g,
        items: g.items.map((item) =>
          rotationKey(item.view) === rotationKey(v)
            ? {
                ...item,
                view: { ...item.view, rotation: reset ? 0 : v.rotation },
              }
            : item,
        ),
      })),
    );
  }
  const [groups, set] = useState<Group[]>([]);
  function initialize(v: View, data: Workspace, deepLink: boolean) {
    const next = [group(orient(v)), group(orient(v))];
    try {
      const saved = JSON.parse(
        localStorage.getItem(storage) ||
          sessionStorage.getItem(storage) ||
          "[]",
      );
      for (const [n, tab] of saved.entries()) {
        const g = next[n] || group(v);
        if (
          n >= 2 &&
          (!/^file-[a-f0-9-]+$/.test(tab?.floating) ||
            !floats.places[tab.floating])
        )
          continue;

        if (!tab) continue;
        const valid = tab.views.filter(
          (x: View) =>
            x.kind === "map" ||
            (data.files.some(
              (f) => f.id === x.file_id && f.submission_id === x.submission_id,
            ) &&
              (x.kind === "glb" ||
                x.kind === "model" ||
                data.pages.some(
                  (p) => p.id === x.page_id && p.file_id === x.file_id,
                ))),
        );
        if (valid.length > 0)
          next[Math.min(n, next.length)] = {
            ...g,
            at: Math.max(0, valid.indexOf(tab.views[tab.at])),
            items: valid.map((v: View) =>
              instance(orient({ ...v, rotation: 0 })),
            ),
            floating: n >= 2 ? tab.floating : undefined,
          };
      }
    } catch {}
    if (deepLink) {
      // Opening an issue must not discard other saved tabs or detached views.
      const first = next[0];
      const index = first.items.findIndex(
        ({ view }) =>
          view.page_id === v.page_id &&
          view.submission_id === v.submission_id &&
          view.file_id === v.file_id &&
          view.kind === v.kind,
      );
      first.at = index < 0 ? first.items.length : index;
      first.items[first.at] = instance(orient(v));
    }
    set(next);
    return next[0].items[next[0].at].view;
  }
  useEffect(() => {
    if (!groups.length) return;
    try {
      const saved = groups.map((g) => ({
        floating: g.floating,
        at: g.at,
        views: g.items.map(({ view: { focus, ...view } }) => view),
      }));
      localStorage.setItem(storage, JSON.stringify(saved));
    } catch {}
  }, [storage, groups]);
  const current = groups.map((g) => g.items[g.at]);
  const views = current.map((x) => x.view);
  function update(n: number, change: (g: Group) => Group) {
    set((gs) => gs.map((g, i) => (n === i ? change(g) : g)));
  }
  function move(n: number, v: View, push = true) {
    update(n, (g) => ({
      ...g,
      items: g.items.map((item, i) =>
        i === g.at
          ? {
              ...item,
              view: v,
              back: push ? [...item.back, item.view] : item.back,
              next: push ? [] : item.next,
            }
          : item,
      ),
    }));
  }
  function navigate(n: number, back: boolean) {
    const active = current[n];
    const stack = back ? active.back : active.next;
    const v = stack.at(-1);
    if (!v) return;
    update(n, (g) => ({
      ...g,
      items: g.items.map((item, i) =>
        i === g.at
          ? {
              ...item,
              view: v,
              back: back ? stack.slice(0, -1) : [...item.back, item.view],
              next: back ? [...item.next, item.view] : stack.slice(0, -1),
            }
          : item,
      ),
    }));
    return v;
  }
  function duplicate(n: number, v: View) {
    const entry = instance(orient(v));
    update(n, (g) => ({
      ...g,
      items: [...g.items, entry],
      at: g.items.length,
    }));
  }
  function transfer(
    n: number,
    i: number,
    dest: number,
    id?: string,
    split = true,
    whole = false,
  ) {
    set((gs) => {
      const result = [...gs],
        src = gs[n];
      const moving = whole ? src.items : [src.items[i]];
      if (whole) result.splice(n, 1);
      else {
        const rest = src.items.filter((_, index) => index !== i);
        result[n] = rest.length
          ? {
              ...src,
              items: rest,
              at: Math.max(0, rest.indexOf(src.items[src.at])),
            }
          : group({
              submission_id: moving[0].view.submission_id,
              zoom: 1,
              rotation: 0,
            });
      }
      if (id) result.push({ floating: id, items: moving, at: 0, closed: [] });
      else {
        // Keep the existing drawing opposite the dropped tab when creating a split.
        if (!split && dest === 0 && n !== 0)
          [result[0], result[1]] = [result[1], result[0]];
        if (
          !split &&
          dest === 0 &&
          n === 0 &&
          result[0].items.some((x) => x.view.file_id || x.view.kind)
        )
          [result[0], result[1]] = [result[1], result[0]];
        const target = result[dest],
          existing = target.items.filter((x) => x.view.file_id || x.view.kind);
        if (
          !split &&
          existing.length === 1 &&
          !!moving[0].view.page_id &&
          existing[0].view.submission_id === moving[0].view.submission_id &&
          existing[0].view.page_id === moving[0].view.page_id &&
          !existing[0].back.length
        )
          existing.pop();
        result[dest] = {
          ...target,
          items: [...existing, ...moving],
          at: existing.length + (whole ? src.at : 0),
        };
      }
      return result;
    });
  }
  return {
    groups,
    transfer,
    rotation,
    remember,
    orient,
    views,
    move,
    navigate,
    duplicate,
    current,
    update,
    initialize,
    swap: () => set((gs) => [gs[1], gs[0], ...gs.slice(2)]),
  };
}
export function FileTabs({
  docs,
  n,
  data,
  focus,
  drag,
  detach,
}: {
  drag: (e: React.PointerEvent, i: number) => void;
  detach: (i: number) => void;
  docs: ReturnType<typeof useDocuments>;
  n: number;
  data: Workspace;
  focus: (v: View) => void;
}) {
  const group = docs.groups[n],
    ref = useRef<HTMLDivElement>(null);
  const active = group.items[group.at];
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (el) el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active.key]);
  function select(i: number) {
    docs.update(n, (g) => ({ ...g, at: i }));
    focus(group.items[i].view);
  }
  function close(i: number) {
    const items = group.items.filter((_, j) => j !== i);
    const at =
      i < group.at ? group.at - 1 : Math.min(group.at, items.length - 1);
    docs.update(n, (g) => ({
      items,
      at,
      closed: [...g.closed.slice(-19), g.items[i]],
    }));
    focus(items[at].view);
  }
  return (
    <>
      {(active.view.file_id || active.view.kind || group.items.length > 1) && (
        <div className="fileTabs" ref={ref}>
          {group.items.map(({ key, view }, i) => {
            const page = data.pages.find((x) => x.id === view.page_id),
              file = data.files.find(
                (f) =>
                  f.id === view.file_id &&
                  f.submission_id === view.submission_id,
              );
            const name = page
              ? label(page) + " · p. " + page.page_no
              : file?.slot || (view.kind === "map" ? "Site map" : "View");
            return (
              <div key={key}>
                <button
                  aria-pressed={group.at === i}
                  title={(file?.file_name || "View") + " · " + name}
                  onPointerDown={(e) => drag(e, i)}
                  onClick={() => select(i)}
                >
                  {name}
                </button>
                {group.items.length > 1 && (
                  <button
                    title={"Close file tab " + (i + 1)}
                    aria-label={"Close file tab " + (i + 1)}
                    onClick={() => close(i)}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {(active.view.file_id || active.view.kind) && (
        <button
          title="Open drawing in separate window"
          aria-label="Pop out drawing"
          onClick={() => detach(group.at)}
        >
          <ExternalLink size={15} />
        </button>
      )}
      {group.closed.length > 0 && (
        <button
          aria-label="Reopen file tab"
          title="Reopen file tab"
          onClick={() => {
            const item = group.closed.at(-1)!;
            docs.update(n, (g) => ({
              items: [...g.items, item],
              closed: g.closed.slice(0, -1),
              at: g.items.length,
            }));
            focus(item.view);
          }}
        >
          <RotateCcw size={15} />
        </button>
      )}
      {(active.view.file_id || active.view.kind) && (
        <button
          className="blue"
          aria-label="Duplicate file tab"
          title="Open another view of this file"
          onClick={() => {
            docs.duplicate(n, active.view);
            focus(active.view);
          }}
        >
          <Plus size={16} />
        </button>
      )}
    </>
  );
}
