import { useState } from "react";
import { ArrowUpRight, Search, Sheet, MessageSquareText } from "lucide-react";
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
  if (!log) return null;
  const areas = Array.from(
    new Set(data.issues.map((i) => i.functional_area).filter(Boolean)),
  ).sort();
  const anchorsByIssue = byIssue(data.anchors);
  const eventsByIssue = byIssue(data.events);
  const records = data.issues.map((i) => {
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
    const searchText = [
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
    };
  });
  const visible = records.filter(
    ({ i, searchText, locations, origin }) =>
      (scope === "all" ||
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
                onClick={() => change(k)}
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
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(
                ({
                  i,
                  source,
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
                          source && "Imported #" + source["No."],
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                      {i.body}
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
