import { useState } from "react";
import { api, uid } from "./types";
export default function Exchange({ root, sid, read, bad }: any) {
  const [batch, set] = useState(""),
    [file, upload] = useState<File>(),
    [template, format] = useState<File>(),
    [rows, preview] = useState<any[]>([]),
    [keys, check] = useState<string[]>([]),
    [rev, revision] = useState(""),
    [msg, say] = useState(""),
    [id, request] = useState(uid);
  function form() {
    const data = new FormData();
    data.append("submission_id", sid);
    return data;
  }
  async function download() {
    const d = form();
    if (template) d.append("template", template);
    const r = await fetch("/api/" + root + "/export", {
      method: "POST",
      body: d,
      headers: { "X-Review": "1" },
    });
    if (!r.ok) {
      bad(await r.json().then((e) => new Error(e.detail)));
      return;
    }
    const b = r.headers.get("x-batch")!;
    set(b);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download = "review-" + b + ".xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function send(commit = false) {
    const d = form();
    d.append("file", file!);
    d.append("request_id", id);
    d.append("batch", batch);
    d.append("revision", rev);
    if (commit) d.append("accepted", JSON.stringify(keys));
    try {
      const r = await api(root + "/exchange", d);
      preview(commit ? [] : r.rows);
      check([]);
      request(uid());
      say(commit ? r.applied.length + " rows saved." : "Select rows to apply.");
      if (commit) await read();
    } catch (e) {
      bad(e);
    }
  }
  return (
    <div className="stack">
      <label>
        Optional template · B–S with a Legend row
        <input
          type="file"
          accept=".xlsx"
          onChange={(e) => format(e.target.files?.[0])}
        />
      </label>
      <button className="primary" onClick={download}>
        Export issued register
      </button>
      <h3>Review returned rows</h3>
      <p>
        Use the batch ID from the export filename. Leave blank for historical
        drafts.
      </p>
      <input
        placeholder="Batch UUID"
        value={batch}
        onChange={(e) => {
          set(e.target.value);
          preview([]);
        }}
      />
      <input
        type="file"
        accept=".xlsx"
        onChange={(e) => {
          upload(e.target.files?.[0]);
          preview([]);
        }}
      />
      {batch && (
        <input
          placeholder="Intended revision"
          onChange={(e) => revision(e.target.value)}
        />
      )}
      <button className="outline" disabled={!file} onClick={() => send()}>
        Preview rows
      </button>
      {msg}
      {rows.map((r, j) => (
        <label key={j}>
          <input
            type="checkbox"
            disabled={!!r.reason}
            checked={keys.includes(r.key)}
            onChange={(e) =>
              check(
                e.target.checked
                  ? [...keys, r.key]
                  : keys.filter((k) => k !== r.key),
              )
            }
          />
          #{r.key} · {r.reason || r.comment} {r.response?.join(" ")}
        </label>
      ))}
      {keys.length > 0 && (
        <button
          disabled={!!batch && !rev}
          className="primary"
          onClick={() => send(true)}
        >
          Apply {keys.length} selected
        </button>
      )}
    </div>
  );
}
