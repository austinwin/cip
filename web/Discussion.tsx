import { useState } from "react";
import { Reply, LockKeyhole, Send, X } from "lucide-react";
import { Attach, Evidence } from "./Attachments";
import { roles } from "./Users";
import { badge, label } from "./types";

function message(event) {
  return event.changes.body || event.note || event.action;
}
export function Quote({ event, cancel }: { event: any; cancel?: () => void }) {
  return (
    <div className="quoted">
      <button
        type="button"
        title="Go to original message"
        onClick={() =>
          document
            .getElementById("message-" + event.id)
            ?.scrollIntoView({ block: "center" })
        }
      >
        <b>{event.display_name}</b>
        <span>{message(event)}</span>
      </button>
      {cancel && (
        <button type="button" onClick={cancel} aria-label="Cancel quoted reply">
          <X size={15} />
        </button>
      )}
    </div>
  );
}
export function Editor({
  value,
  change,
  placeholder,
  required = false,
  autoFocus = false,
}) {
  const [preview, toggle] = useState(false);
  return (
    <div className="writeBox">
      <div className="row">
        <button
          type="button"
          aria-pressed={!preview}
          onClick={() => toggle(false)}
        >
          Write
        </button>
        <button
          type="button"
          aria-pressed={preview}
          onClick={() => toggle(true)}
        >
          Preview
        </button>
      </div>
      {preview ? (
        <div className="previewText">
          {value.trim() || "Nothing to preview yet"}
        </div>
      ) : (
        <textarea
          autoFocus={autoFocus}
          aria-label={placeholder}
          placeholder={placeholder}
          maxLength={10000}
          required={required}
          value={value}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (
              (e.metaKey || e.ctrlKey) &&
              e.key === "Enter" &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
      )}
    </div>
  );
}
export function Discussion({
  events,
  canReply,
  reply,
  initials,
  timestamp,
  evidence,
}) {
  const byId = new Map(events.map((e) => [e.id, e]));
  return (
    <>
      <div className="row">
        <strong>Conversation</strong>
        <small className="count">{events.length}</small>
      </div>
      <div className="conversation">
        {events.map((e) => {
          const parent = byId.get(e.changes.reply_to);
          const privateNote = e.visibility === "internal";
          return (
            <article
              key={e.id}
              id={"message-" + e.id}
              className={"message" + (privateNote ? " privateNote" : "")}
            >
              <div className="row">
                <i>{initials(e.display_name)}</i>
                <div>
                  <b>{e.display_name}</b>
                  <small>
                    {roles[e.changes.role]} · {timestamp(e.recorded_at)}
                  </small>
                </div>
                {canReply && (
                  <button
                    type="button"
                    title={"Reply to " + e.display_name}
                    aria-label={"Reply to " + e.display_name}
                    onClick={() => reply(e)}
                  >
                    <Reply size={16} />
                  </button>
                )}
              </div>
              <div className="messageBody">
                <small>
                  {privateNote && (
                    <>
                      <LockKeyhole size={12} /> Internal ·{" "}
                    </>
                  )}
                  {{
                    reply: "Replied",
                    note: "Note",
                    create: "Opened",
                    respond: "Responded",
                    assign: "Assigned",
                    locate: "Linked evidence",
                    move: "Moved marker",
                    verify: "Verified",
                    resolve: "Resolved",
                    draft: "Drafted",
                  }[e.action] || e.action}{" "}
                  {e.action_code || e.resolve_code}
                </small>
                {parent && <Quote event={parent} />}
                {e.note && <p>{e.note}</p>}
                <Evidence event={e} />
                {e.changes.body && e.action === "edit" && (
                  <p>{e.changes.body}</p>
                )}
                {!["reply", "note"].includes(e.action) && (
                  <details>
                    <summary>
                      {e.changes.previous && badge[e.changes.previous] + " → "}
                      {badge[e.changes.status]}
                    </summary>
                    {Object.entries(e.changes)
                      .filter(
                        ([k, v]) =>
                          v &&
                          ![
                            "added",
                            "marker",
                            "points",
                            "status",
                            "previous",
                            "role",
                            "drawing",
                            "reply_to",
                          ].includes(k),
                      )
                      .map(([k, v]) =>
                        k === "source_row" ? (
                          <div key={k}>
                            <strong>Original workbook values</strong>
                            {Object.entries(v as Record<string, string>).map(
                              ([name, value]) => (
                                <p key={name}>
                                  {name} · {value}
                                </p>
                              ),
                            )}
                          </div>
                        ) : (
                          <p key={k}>
                            {k.replaceAll("_", " ")} · {String(v)}
                          </p>
                        ),
                      )}
                    {e.evidence_id && (
                      <button onClick={() => evidence(e.evidence_id)}>
                        View evidence
                      </button>
                    )}
                  </details>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
export function NewComment({
  drawing,
  page,
  submission,
  members,
  submit,
  saving,
}) {
  const [scope, set] = useState(drawing ? "design" : page ? "sheet" : "review");
  const [body, write] = useState("");
  const [files, attach] = useState<File[]>([]);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!body.trim()) return;
        submit({
          ...Object.fromEntries(new FormData(e.currentTarget)),
          scope,
          body,
          files,
          action: "create",
          submission_id: submission,
          ...(scope === "design"
            ? {
                design_id: drawing.id,
                design_version: drawing.version,
                note: "Saved drawing",
              }
            : scope === "sheet"
              ? {
                  anchors: [
                    {
                      submission_id: submission,
                      file_id: page.file_id,
                      page_id: page.id,
                      kind: "pdf",
                      geometry: { scope: "sheet" },
                    },
                  ],
                }
              : { note: "Entire review" }),
        });
      }}
    >
      <label>
        Comment on
        <select
          aria-label="Comment on"
          className="scope"
          value={scope}
          onChange={(e) => set(e.target.value)}
        >
          {drawing && (
            <option value="design">
              Design · {drawing.title} · v{drawing.version}
            </option>
          )}
          {!drawing && page && (
            <option value="sheet">
              This sheet · {label(page)} · p. {page.page_no}
            </option>
          )}
          <option value="review">Entire review</option>
        </select>
      </label>
      <Editor
        value={body}
        change={write}
        placeholder="Write a comment…"
        required
        autoFocus
      />
      <Attach files={files} change={attach} disabled={saving} />
      <select name="assigned_to" aria-label="Assign comment">
        <option value="">Unassigned</option>
        {members.map((m) => (
          <option value={m.id} key={m.id}>
            {m.display_name}
          </option>
        ))}
      </select>
      <input placeholder="Discipline (optional)" name="area" />
      <small>
        Starts an issued thread. An assigned consultant can see shared messages.
      </small>
      <button className="primary" disabled={!body.trim() || saving}>
        <Send size={16} />
        Post comment
      </button>
    </form>
  );
}
