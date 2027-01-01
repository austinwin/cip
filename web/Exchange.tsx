import { useState, useRef } from "react";
import { Download, ScanText, Check } from "lucide-react";
import { api, uid } from "./types";
export default function Exchange({
  root,
  sid,
  read,
}: {
  root: string;
  sid: string;
  read: () => Promise<unknown>;
}) {
  const [error, fail] = useState("");
  const bad = (e: unknown) =>
    fail(e instanceof Error ? e.message : "Could not process this workbook.");
  const picker = useRef<HTMLInputElement>(null);
  const [mode, tab] = useState("Export log"),
    [pending, busy] = useState(false);
  const returned = mode === "Review returns";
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
    say("Export ready. Keep the batch ID in the filename to review returns.");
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
    d.append("batch", returned ? batch.trim() : "");
    d.append("revision", returned ? rev.trim() : "");
    if (commit) d.append("accepted", JSON.stringify(keys));
    try {
      const r = await api(root + "/exchange", d);
      preview(commit ? [] : r.rows);
      check([]);
      request(uid());
      say(
        commit
          ? r.applied.length +
              (returned
                ? r.applied.length === 1
                  ? " response saved."
                  : " responses saved."
                : r.applied.length === 1
                  ? " draft created."
                  : " drafts created.")
          : r.rows.length
            ? ""
            : "No comments were found in the workbook.",
      );
      if (commit) {
        upload(undefined);
        if (picker.current) picker.current.value = "";
      }
      if (commit) await read();
    } catch (e) {
      bad(e);
    }
  }
  function reset() {
    check([]);
    preview([]);
    say("");
    fail("");
    request(uid());
  }
  async function perform(fn: () => Promise<void>) {
    busy(true);
    say("");
    fail("");
    try {
      await fn();
    } catch (error) {
      bad(error);
    } finally {
      busy(false);
    }
  }
  const valid = rows.filter((r) => !r.reason).map((r) => r.key);
  return (
    <div className="stack">
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      <div className="segmented">
        {["Export log", "Import history", "Review returns"].map((t) => (
          <button
            key={t}
            disabled={pending}
            aria-pressed={t === mode}
            onClick={() => {
              if (mode !== t) {
                reset();
                upload(undefined);
                format(undefined);
                tab(t);
              }
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {mode === "Export log" ? (
        <>
          <p>
            Download the project comments log. Drafts and internal notes stay
            private. Use a template to keep the header and legend from an
            existing log.
          </p>
          <label>
            Workbook template · Optional
            <input
              type="file"
              accept=".xlsx"
              disabled={pending}
              onChange={(e) => {
                format(e.target.files?.[0]);
                say("");
                fail("");
              }}
            />
          </label>
          <small>
            {template
              ? "The export replaces the comment rows. Check other sheets and header details before sharing."
              : "Supports combined comments logs with headers in B10–S10 and a legend below the comments."}
          </small>
          <button
            className="primary"
            disabled={pending}
            onClick={() => perform(download)}
          >
            <Download size={16} />
            Export issued register
          </button>
        </>
      ) : (
        <>
          <p>
            {returned
              ? "Check the consultant’s responses against the original export. Only reviewed changes in columns L–N will be applied."
              : "Preview a combined comments log. Selected comments become unlocated drafts on this submission. Original references and responses stay in the history. They do not change decisions or assign people."}
          </p>
          {returned && (
            <label>
              Batch ID from the export filename
              <input
                placeholder="Batch UUID"
                disabled={pending}
                value={batch}
                onChange={(e) => {
                  set(e.target.value);
                  reset();
                }}
              />
            </label>
          )}
          <label>
            Comments workbook
            <input
              key={mode}
              ref={picker}
              disabled={pending}
              type="file"
              accept=".xlsx"
              onChange={(e) => {
                const f = e.target.files?.[0];
                const id = f?.name.match(
                  /^review-([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})/i,
                );
                if (returned && id) set(id[1]);
                upload(f);
                reset();
              }}
            />
          </label>
          {!rows.length ? (
            <button
              className="primary"
              disabled={pending || !file || (returned && !batch.trim())}
              onClick={() => perform(() => send())}
            >
              <ScanText size={16} />
              Preview rows
            </button>
          ) : (
            <>
              <div className="row">
                <strong>
                  {valid.length} of {rows.length} eligible
                </strong>
                <span />
                <button
                  className="blue"
                  disabled={pending || !valid.length}
                  onClick={() =>
                    check(keys.length === valid.length ? [] : valid)
                  }
                >
                  {keys.length && keys.length === valid.length
                    ? "Clear selection"
                    : "Select all eligible"}
                </button>
              </div>
              <div className="preview">
                {rows.map((r, j) => (
                  <label key={j}>
                    <input
                      type="checkbox"
                      disabled={pending || !!r.reason}
                      checked={!r.reason && keys.includes(r.key)}
                      onChange={(e) =>
                        check(
                          e.target.checked
                            ? [...keys, r.key]
                            : keys.filter((k) => k !== r.key),
                        )
                      }
                    />
                    <div>
                      <strong>
                        #{r.key || "—"} · {r.area || "General"}
                      </strong>
                      <small>
                        {[r.reviewer, r.sheet].filter(Boolean).join(" · ")}
                      </small>
                      {r.comment}
                      {returned && (
                        <small>{r.response?.filter(Boolean).join(" · ")}</small>
                      )}
                      {r.reason && <em>{r.reason}</em>}
                    </div>
                  </label>
                ))}
              </div>
              {returned && (
                <label>
                  Intended revision
                  <input
                    placeholder="Intended revision"
                    value={rev}
                    disabled={pending}
                    onChange={(e) => revision(e.target.value)}
                  />
                </label>
              )}
              <button
                disabled={pending || !keys.length || (returned && !rev.trim())}
                className="primary"
                onClick={() => perform(() => send(true))}
              >
                <Check size={16} />
                {returned ? "Apply responses" : "Create drafts"} ({keys.length})
              </button>
            </>
          )}
        </>
      )}
      {(pending || msg) && (
        <small role="status">{pending ? "Processing workbook…" : msg}</small>
      )}
    </div>
  );
}
