import { useRef, useState, useEffect } from "react";
import { Plus, X, RotateCcw } from "lucide-react";
import { uid, label, type View, type Workspace } from "./types";
type Instance = { key: string; view: View; back: View[]; next: View[] };
type Group = { at: number; items: Instance[]; closed: Instance[] };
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
export function useDocuments(storage: string) {
  const [groups, set] = useState<Group[]>([]);
  function initialize(v: View, data: Workspace, deepLink: boolean) {
    const next = [group(v), group(v)];
    if (!deepLink)
      try {
        const saved = JSON.parse(sessionStorage.getItem(storage) || "[]");
        for (const [n, g] of next.entries()) {
          const tab = saved[n];
          if (!tab) continue;
          const valid = tab.views.filter(
            (x: View) =>
              x.kind === "map" ||
              (data.files.some(
                (f) =>
                  f.id === x.file_id && f.submission_id === x.submission_id,
              ) &&
                (x.kind === "glb" ||
                  x.kind === "model" ||
                  data.pages.some(
                    (p) => p.id === x.page_id && p.file_id === x.file_id,
                  ))),
          );
          if (valid.length > 0)
            next[n] = {
              ...g,
              at: Math.max(0, valid.indexOf(tab.views[tab.at])),
              items: valid.map(instance),
            };
        }
      } catch {}
    set(next);
    return next[0].items[next[0].at].view;
  }
  useEffect(() => {
    if (!groups.length) return;
    try {
      const saved = groups.map((g) =>
        g.items.length > 1
          ? {
              at: g.at,
              views: g.items.map(({ view: { focus, ...view } }) => view),
            }
          : null,
      );
      if (saved.some(Boolean))
        sessionStorage.setItem(storage, JSON.stringify(saved));
      else sessionStorage.removeItem(storage);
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
    const entry = instance(v);
    update(n, (g) => ({
      ...g,
      items: [...g.items, entry],
      at: g.items.length,
    }));
  }
  return {
    groups,
    views,
    move,
    navigate,
    duplicate,
    current,
    update,
    initialize,
    swap: () => set((gs) => [gs[1], gs[0]]),
  };
}
export function FileTabs({
  docs,
  n,
  data,
  focus,
}: {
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
