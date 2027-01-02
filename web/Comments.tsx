import { useMemo, useState } from "react";
import {
  Paperclip,
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
  Plus,
  ArrowUpRight,
  Search,
  Sheet,
  MessageSquareText,
} from "lucide-react";
import { badge, type Workspace, type Issue } from "./types";

function byIssue<T extends { issue_id?: string }>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = row.issue_id;
    if (!id) continue;
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

function commentRows(data: Workspace, userName: (id: string) => string) {
  const anchorsByIssue = byIssue(data.anchors);
  const eventsByIssue = byIssue(data.events);
  return data.issues.map((i) => {
    const locations = anchorsByIssue.get(i.id) || [];
    const events = eventsByIssue.get(i.id) || [];
    const source = events.find((e) => e.action === "historical")?.changes
      .source_row;
    const author =
      source?.Reviewer ||
      (events[0]?.event_version === 1
        ? events[0].display_name
        : data.members.find((m) => m.id === i.author_id)?.display_name);
    const last = (action: string) =>
      events.findLast((e) => e.action === action);
    const sub = data.submissions.find((s) => s.id === i.origin_id);
    const origin = events[0]?.changes;
    const references =
      locations
        .filter((a) => !a.prior_id)
        .map((a) => a.label)
        .join(", ") ||
      origin?.drawing?.title ||
      (origin?.scope === "review" ? "Entire review" : "");
    const revised = locations
      .filter((a) => a.prior_id)
      .map((a) => a.label)
      .join(", ");
    const response = last("respond"),
      resolve = last("resolve"),
      verify = last("verify"),
      final = last("mylar") || verify;
    const files = events.flatMap((e) => e.attachments || []);
    const searchText = [
      ...files.map((f) => f.name),
      ...events.map((e) => e.display_name),
      i.number,
      ...Object.values(source || {}),
      response?.changes.responder,
      response?.display_name,
      i.body,
      ...events.map((e) => e.note),
      i.functional_area,
      references,
      revised,
      author,
      userName(i.assigned_to),
      response?.note,
      resolve?.note,
    ]
      .join(" ")
      .toLowerCase();
    return {
      i,
      locations,
      origin,
      source,
      author,
      sub,
      references,
      revised,
      response,
      resolve,
      verify,
      final,
      searchText,
      files,
      replies: events.filter((e) => e.action === "reply" || e.action === "note")
        .length,
      latest: events.at(-1)?.recorded_at || i.created_at,
    };
  });
}

export function Comments({
  log,
  add,
  pageId,
  submissionId,
  data,
  select,
  filter,
  queue,
  pm,
  excel,
  open,
  unmatched,
  userName,
}: {
  log: boolean;
  add?: () => void;
  pageId?: string;
  submissionId: string;
  data: Workspace;
  select: string;
  filter: string;
  queue: (s: string) => void;
  pm: boolean;
  excel: () => void;
  open: (i: Issue) => void;
  unmatched: (i: Issue) => boolean;
  userName: (id: string) => string;
}) {
  const [q, search] = useState(""),
    [discipline, limit] = useState(""),
    [scope, scopeTo] = useState("all"),
    [mode, change] = useState("Review");
  const [sort, sortBy] = useState("No."),
    [reverse, desc] = useState(false);
  const records = useMemo(
    () => (log ? commentRows(data, userName) : []),
    [data, log],
  );
  if (!log) return null;
  const areas = Array.from(
    new Set(data.issues.map((i) => i.functional_area).filter(Boolean)),
  ).sort();

  const visible = records.filter(
    ({ i, searchText, locations, origin, files, source }) =>
      (scope === "all" ||
        (scope === "files" && files.length > 0) ||
        (scope === "imported" && source) ||
        (scope === "sheet" &&
          !!pageId &&
          locations.some(
            (a) => a.page_id === pageId && a.submission_id === submissionId,
          )) ||
        (scope === "review" && origin?.scope === "review") ||
        (scope === "design" && origin?.drawing)) &&
      (!discipline || i.functional_area === discipline) &&
      (filter === "all" ||
        filter === i.status ||
        (filter === "unmatched" && unmatched(i))) &&
      (/^#\d+$/.test(q.trim())
        ? String(i.number) === q.trim().slice(1)
        : searchText.includes(q.trim().toLowerCase())),
  );
  const columns = {
    Review: ["Reviewer", "Sheet / reference", "Responsible party"],
    Responses: ["Action code", "Response", "Responder"],
    Resolution: ["Decision", "Final response", "Verification"],
  };
  function value(r: (typeof records)[number]) {
    return (
      {
        "No.": r.i.number,
        Comment: r.i.body,
        Reviewer: r.author,
        "Sheet / reference": r.references || r.source?.Sheets,
        "Responsible party": userName(r.i.assigned_to),
        Status: badge[r.i.status],
        "Action code": r.response?.action_code || r.source?.Action,
        Response: r.response?.note || r.source?.Response,
        Responder:
          r.response?.changes.responder ||
          r.response?.display_name ||
          r.source?.Responder,
        Decision: r.resolve?.resolve_code || r.source?.Resolution,
        "Final response": r.resolve?.note || r.source?.["Final response"],
        Verification: r.i.closure_basis,
      }[sort] || ""
    );
  }
  visible.sort((a, b) => compare(value(a), value(b)) * (reverse ? -1 : 1));
  return (
    <main className="ledger">
      <div className="logHeading row">
        <div>
          <h1>Comments log</h1>
          <p>
            Showing {visible.length} of {records.length} comments across all
            submissions
          </p>
        </div>
        <span />
        {add && (
          <button className="primary addComment" onClick={add}>
            <MessageSquareText size={16} />
            New comment
          </button>
        )}
        {pm && (
          <button className="outline" onClick={excel}>
            <Sheet size={17} />
            Excel exchange
          </button>
        )}
      </div>
      <div className="logCard">
        <div className="logTools">
          <div className="segmented">
            {Object.keys(columns).map((k) => (
              <button
                key={k}
                aria-pressed={mode === k}
                onClick={() => {
                  change(k);
                  sortBy("No.");
                  desc(false);
                }}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="find">
            <Search size={16} />
            <input
              aria-label="Search comments"
              placeholder="Find a comment, person or sheet"
              type="search"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <select
            aria-label="Comment scope"
            value={scope}
            onChange={(e) => scopeTo(e.target.value)}
          >
            <option value="all">All locations</option>
            <option value="files">With attachments</option>
            <option value="imported">From Excel</option>
            <option value="sheet" disabled={!pageId}>
              Current sheet
            </option>
            <option value="review">Entire review</option>
            {add && <option value="design">CAD drawings</option>}
          </select>
          <select
            value={discipline}
            aria-label="Functional area"
            onChange={(e) => limit(e.target.value)}
          >
            <option value="">All areas</option>
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <select
            value={filter}
            aria-label="Status"
            onChange={(e) => queue(e.target.value)}
          >
            <option value="all">All statuses</option>
            {Object.entries({ ...badge, unmatched: "Unmatched" }).map(
              ([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ),
            )}
          </select>
        </div>
        <div className="logRows">
          <table>
            <thead>
              <tr>
                {["No.", "Comment", ...columns[mode], "Status", ""].map((t) => (
                  <th
                    key={t}
                    aria-sort={
                      t === sort
                        ? reverse
                          ? "descending"
                          : "ascending"
                        : undefined
                    }
                  >
                    {t && (
                      <button
                        title={"Sort by " + t}
                        onClick={() => {
                          desc(t === sort && !reverse);
                          sortBy(t);
                        }}
                      >
                        {t}
                        {sort === t ? (
                          reverse ? (
                            <ArrowDown size={13} />
                          ) : (
                            <ArrowUp size={13} />
                          )
                        ) : (
                          <ArrowUpDown size={12} />
                        )}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(
                ({
                  i,
                  source,
                  files,
                  sub,
                  author,
                  references,
                  revised,
                  response,
                  resolve,
                  verify,
                  final,
                }) => (
                  <tr
                    key={i.id}
                    className={select === i.id ? "sel" : ""}
                    onClick={() => open(i)}
                  >
                    <td>
                      <button
                        className="blue"
                        aria-label={"Open issue " + i.number}
                      >
                        #{i.number}
                      </button>
                    </td>
                    <td>
                      <small>
                        {[
                          sub && sub.stage + " Rev " + sub.revision,
                          i.functional_area,
                          source &&
                            (source["No."]
                              ? "Imported #" + source["No."]
                              : "Imported"),
                          source?.Workbook,
                          source?.Worksheet &&
                            source.Worksheet + " · row " + source.Row,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                      {i.body}
                      {!!files.length && (
                        <small className="attachmentCount">
                          <Paperclip size={12} /> {files.length}{" "}
                          {files.length === 1 ? "file" : "files"}
                        </small>
                      )}
                    </td>
                    {mode === "Review" ? (
                      <>
                        <td data-label={columns[mode][0]}>{author || "—"}</td>
                        <td data-label={columns[mode][1]}>
                          {references || "Unlocated"}
                          {source && (
                            <small>
                              {[source.Document, source.Sheets, source.Revised]
                                .filter(Boolean)
                                .join(" · ")}
                            </small>
                          )}
                          {revised && <small>Revised · {revised}</small>}
                        </td>
                        <td data-label={columns[mode][2]}>
                          {userName(i.assigned_to)}
                        </td>
                      </>
                    ) : mode === "Responses" ? (
                      <>
                        <td data-label={columns[mode][0]}>
                          {response?.action_code || source?.Action || "—"}
                        </td>
                        <td data-label={columns[mode][1]}>
                          {response?.note || source?.Response || "—"}
                          {!response && source?.Response && (
                            <small>From workbook</small>
                          )}
                        </td>
                        <td data-label={columns[mode][2]}>
                          {response?.changes.responder ||
                            response?.display_name ||
                            source?.Responder ||
                            "—"}
                        </td>
                      </>
                    ) : (
                      <>
                        <td data-label={columns[mode][0]}>
                          {resolve?.resolve_code || source?.Resolution || "—"}
                          {!resolve && source?.Resolution && (
                            <small>From workbook</small>
                          )}
                          <small>{resolve?.changes.meeting}</small>
                        </td>
                        <td data-label={columns[mode][1]}>
                          {resolve?.note || source?.["Final response"] || "—"}
                        </td>
                        <td data-label={columns[mode][2]}>
                          {i.closure_basis === "verified"
                            ? "Verified"
                            : i.closure_basis === "decision"
                              ? "By decision"
                              : "—"}
                          <small>
                            {final &&
                              new Date(final.recorded_at).toLocaleDateString()}
                          </small>
                        </td>
                      </>
                    )}
                    <td>
                      <small className={"badge " + i.status}>
                        {badge[i.status]}
                      </small>
                    </td>
                    <td>
                      <ArrowUpRight size={17} />
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {!visible.length && (
            <div className="blank">
              <MessageSquareText size={26} />
              <h3>
                {records.length ? "No comments match" : "No comments yet"}
              </h3>
              {!!records.length && (
                <button
                  className="blue"
                  onClick={() => {
                    limit("");
                    scopeTo("all");
                    queue("all");
                    search("");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});
const compare = (a, b) => collator.compare(String(a || ""), String(b || ""));
export const initialQuery = { text: "", filter: "", order: "number" };
export function CommentsPane({
  data,
  userName,
  pageId,
  sid,
  item,
  query,
  change,
  open,
  add,
  expand,
}) {
  const { filter, order, text } = query;
  const records = useMemo(() => commentRows(data, userName), [data]);
  const q = text.trim().toLowerCase();
  const visible = records
    .filter((r) => {
      if (
        q &&
        (/^#\d+$/.test(q)
          ? String(r.i.number) !== q.slice(1)
          : !r.searchText.includes(q))
      )
        return false;
      if (filter === "sheet")
        return (
          !!pageId &&
          r.locations.some(
            (l) => l.page_id === pageId && l.submission_id === sid,
          )
        );
      if (filter === "files") return r.files.length;
      if (filter === "imported") return r.source;
      return !filter || r.i.status === filter;
    })
    .sort((a, b) => {
      switch (order) {
        case "activity":
          return b.latest.localeCompare(a.latest);
        case "author":
          return compare(a.author, b.author);
        case "sheet":
          return compare(
            a.references || a.source?.Sheets,
            b.references || b.source?.Sheets,
          );
        case "newest":
          return b.i.number - a.i.number;
        default:
          return a.i.number - b.i.number;
      }
    });
  return (
    <section className="commentIndex">
      <div className="indexTools">
        <div className="find">
          <Search size={14} />
          <input
            type="search"
            aria-label="Find in comments pane"
            placeholder="Find text, sheet or #ID"
            value={text}
            onChange={(e) => change({ ...query, text: e.target.value })}
          />
        </div>
        <div>
          <select
            aria-label="Filter comment list"
            value={filter}
            onChange={(e) => change({ ...query, filter: e.target.value })}
          >
            <option value="">All comments</option>
            <option value="sheet" disabled={!pageId}>
              Current sheet
            </option>
            <option value="imported">From Excel</option>
            <option value="files">With files</option>
            {Object.entries(badge).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort comment list"
            value={order}
            onChange={(e) => change({ ...query, order: e.target.value })}
          >
            <option value="number">ID ↑</option>
            <option value="newest">ID ↓</option>
            <option value="activity">Recent</option>
            <option value="author">Author</option>
            <option value="sheet">Sheet</option>
          </select>
        </div>
        <div>
          <small>
            {visible.length} of {records.length}
          </small>
          <span />
          {add && (
            <button title="Add review comment" onClick={add}>
              <Plus size={15} />
            </button>
          )}
          <button title="Open full comment table" onClick={expand}>
            <Sheet size={14} />
            Table
          </button>
        </div>
      </div>
      <div className="indexRows">
        {visible.map(({ i, author, files, source, references, replies }) => (
          <button
            key={i.id}
            className="indexRow"
            title={i.body}
            aria-label={"Go to comment " + i.number}
            aria-current={item === i.id}
            onClick={() => open(i.id)}
          >
            <div>
              <strong>#{i.number}</strong>
              <small className={"badge " + i.status}>{badge[i.status]}</small>
            </div>
            <span>{i.body}</span>
            <small>
              {[
                references || source?.Sheets || source?.Document,
                author,
                i.functional_area,
              ]
                .filter(Boolean)
                .join(" · ") || "Unlocated"}
            </small>
            <div>
              {source && <Sheet size={13} aria-label="Imported" />}
              {files.length > 0 && (
                <>
                  <Paperclip size={13} />
                  {files.length}
                </>
              )}
              {replies > 0 && (
                <>
                  <MessageSquareText size={13} />
                  {replies}
                </>
              )}
            </div>
          </button>
        ))}
        {!visible.length && (
          <div className="indexEmpty">
            {records.length ? "No matches" : "No comments yet"}
            {records.length > 0 && (
              <button onClick={() => change(initialQuery)}>
                Clear search and filters
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
