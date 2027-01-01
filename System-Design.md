# ReviewDesk | System design and pilot specification

**Design decision** • One project owns a permanent issue register. An issue can point at several exact locations in several revisions. A location belongs to a specific version of the evidence. A correction creates a new location, preserving what the reviewer originally saw.

This package is an implementation brief, a starter relational migration and two reference tests. It does not contain a deployed service or a running application.

## 1. Synthetic station pilot

The simulated review gives the following test cases. Use synthetic equivalents outside an approved environment. No project PDF, coordinates, model, workbook or user directory is included.

| Case | What the reviewer needs | Pass condition |
|---|---|---|
| #18 • PLC UPS | Primary pin on E-4, supporting locations on E-5 and E-6, a highlight on 13311-14 §3.02.F | Drawing PDF pages 23, 24 and 25 and manual PDF page 363 open independently. One register item and one exported row. |
| #19 • Radio UPS | Same sheets as #18, separate recommendation | The two items can have different owners, responses and closure outcomes. |
| #11 • Bell diameter | One notes sheet, two separate details on S-3 and geotechnical §6.1 | Jump between individual regions on the same page and another file. Verification can cover more than one revised region. |
| #14 • Utility pole | C-4 and E-2, plus a map point | Clicking the site point opens the linked issue and both sheet locations. No automatic map coordinates from sheet pixels. |
| #6 • Removed pond | Verify a plan and the remaining grading note | A corrected plan alone does not close the note. |
| #4 • Project identifier | Workbook E3 differs from drawing G-1, manual and issue text | Present both strings and sources for PM confirmation. Preserve leading zeros. Never merge records by WBS alone. |

The examples are proposed workflows. A log row has no exact pin coordinates, and no point should be invented when importing it.

## 2. Architecture

Start with one web client, one API and a separate worker process built from the same backend repository. Use one database and private file storage. A folder on a single host is adequate for local fixtures if the file adapter implements the same contract. Prefer a private S3-compatible service for shared environments.

| Boundary | Job |
|---|---|
| React and TypeScript client | Project switcher, review workspace, issue register, export preview, map and model panes. Keep local view state per tab. |
| FastAPI service | Validate identity and permissions on every request, issue private file access, manage review state and commits. Use OpenAPI to generate typed clients. |
| PostgreSQL | UUIDs, manifests, comments, geometry, versions, history and access. Add GIN full-text indexing, exact sheet/section lookup and optional PostGIS when spatial queries warrant it. |
| Private object store | Originals, thumbnails, OCR derivatives, controlled exports and model conversions. Store bytes once per immutable upload. Database rows reference object keys. |
| Worker | Process quarantined files with limits. Extract page metadata, text, thumbnail images and cross-reference suggestions. Add a durable PostgreSQL jobs table with leases, deduplication, bounded retry and failure records. |
| Identity | Configurable OIDC. Map immutable issuer and subject to app users. Project roles govern access. Use a test identity provider locally. |

### Upload and indexing

1. The PM creates a submission such as 90% Rev 0. Add file slots such as Drawings, Manual and Geotechnical report. Multiple volumes and individual sheets are valid.
2. Initiate a resumable upload to a random private quarantine key. Check membership, file type and size before transfer. On completion validate actual content, digest and size. Scan and parse with restricted worker privileges and resource ceilings. Reject malformed, encrypted or unsupported inputs with a clear reason. Do not load embedded scripts, remote textures or external file paths.
3. Record immutable file identity, processing state and page count. Extract a fast sheet index and process text in page batches. Permit navigation to cleared files while search indexing continues. Distinguish missing text from an incomplete search. Keep extraction failures visible and retryable.
4. Index physical page numbers from 1. Retain the printed label and drawing number separately. Compare the sheet index with title blocks, flag conflicting or duplicate labels and provide manual correction. Preserve raw labels alongside normalized search aliases. Search for exact tags such as E-4 and 3.02.F as well as prose. Missing or ambiguous links present choices.
5. Seal the package manifest when issued. A later upload creates a successor submission with unchanged file references copied and changed slots replaced. Keep review comments available on a sealed package. No in-place replacement of an issued drawing.

## 3. Review workspace

**Default layout.** File tree and thumbnails on the left, maximum drawing area in the center, selected issue and replies on the right. The register is a resizable bottom drawer or separate full-page view. Show active stage and revision at all times. Open a reference in the other pane by default. Allow linked pan and zoom only after alignment. Back returns to the prior sheet, scale and center. Preserve per-user last position and bookmarks. An explicit completion checkbox records reviewed sheets, including sheets with no comments.

**Daily flow.** The reviewer can pin before typing, add additional references without losing the draft, mark an internal question, assign a discipline and issue the final text. Hover previews a numbered pin. Hide all annotations to inspect the original. Display a dashed marker for suggested positions. Give users a list alternative to marker selection. Show save state, conflicts and upload failures. An activity drawer shows who changed what and when. A PM can consolidate duplicate issues by linking them and recording a withdrawal reason.

**Deep links.** Use /projects/{projectId}/issues/{issueId}?anchor={anchorId}. Resolve through the API after authorization. Restore the exact submission, file, page and view, then pulse the marker and select the thread. If a target is unavailable, show its original citation and a recovery action. Never silently redirect to the latest revision.

### PDF location contract

Use a borderless SVG surface exactly over the displayed page, with a viewBox matching the current PDF.js viewport. Keep the SVG and text layer in the same layout as the canvas. Canvas backing pixels may be scaled for high DPI. Coordinates are independent of this scaling. Use the viewport’s rotation for intrinsic plus user rotation. Do not rotate the outer element via CSS.

1. Convert client coordinates to page-local CSS coordinates using the overlay bounding rectangle. Scale to viewport coordinates. Call convertToPdfPoint for each vertex.
2. Store the resulting unrotated PDF user coordinates without rounding. Save effective PDF page view bounds, user unit and intrinsic rotation when indexing. Store optional reading orientation and focus bounds separately.
3. At reopen, call convertToViewportPoint with the new viewport. With an SVG viewBox draw in viewport units. With a CSS overlay use displayPoint from the companion module. Never apply both scaling methods. For tiled renders use the full-page overlay, not an individual tile.
4. Validate geometry type, number of vertices, finite numbers, page bounds and file membership on the server. One point for a pin, two for an arrow, four for a rectangle and groups of four for text quads. Save selected text as a search aid. Text alone is insufficient for repeated phrases.

Example geometry for a synthetic page, with arbitrary coordinates:

~~~json
{"shape":"point","points":[[412.25,617.5]],"focus":[350,550,510,710],"rotation":0,"space":"pdf-user"}
~~~

The anchor row stores the issue, submission, file, page, purpose and author. Keep original pins immutable. To correct placement, add another anchor with prior_id and record why. Derive the visible active pin from explicit selection events. Show superseded marks only in history. Never burn annotations into the original.

## 4. Lifecycle and database

**Project → submission → package file → source file → page.** The association allows the same unchanged manual in more than one package. A physical page always belongs to one file. A project title, sheet number, WBS, filename or row number is a label, never a primary key.

**Project → issue → locations and review events.** Allocate a unique project number in a transaction under a project lock. The issue table is the current state for fast filtering. Store each mutation, including creation, as one versioned event in the same transaction. Keep original author and imported reviewer attribution separate. A user who imports workbook responses is not automatically the consultant who wrote them.

| Action | Result | Allowed actor and evidence |
|---|---|---|
| Create or edit draft | draft | Reviewer or PM. Internal only. |
| Issue | issued | Authorized City reviewer or PM. Require a confirmed location or documented project-wide scope. Freeze issued text. |
| Respond A | verify | Assigned EOR or PM importing a response. Record explanation, responder and intended revision. |
| Respond C or D | resolution | EOR requests clarification or disagrees. Queue for resolution. |
| Resolve A | verify | PM records meeting date and final response. |
| Resolve D | closed with decision | PM records rationale and final disposition. Do not count it as a verified correction. |
| Verify | closed with verification | Authorized City PM confirms affected evidence and records verification. Cite the exact revised location or approved documentary evidence. |
| Reopen | reopened | City reviewer or PM records the failure and relevant location. Reissue the same ID. |
| Withdraw | withdrawn | PM records justification and any duplicate issue ID. Preserve the thread. |

These role assignments are proposed defaults. Confirm delegation before deployment. Blackline verification and final Mylar action are separate events. An unanswered issue stays open across packages. A PM may record a justified exception to a stage gate. Package approval is a separate versioned project event referring to the exact sealed manifest and outstanding exceptions. Never infer approval from zero open comments.

**Concurrency.** Each command carries expected issue version and a request UUID. Deduplicate first. Lock the issue and compare the version. On conflict return 409 with the latest event so the user can review changes. Append event, update current state and commit atomically. Reject attempts to erase or rewrite history. Restrict the runtime database role to SELECT and INSERT for audit tables, originals and anchors. Use a distinct migration role. Enforce sealed manifest immutability and permitted transitions in the service and database before production.

**Time.** Server-generated UTC timestamps identify who did what. Display local times. For labor reporting start an explicit review session, use activity heartbeats, pause on inactivity, bound long gaps and deduplicate concurrent tabs. Let reviewers submit corrections as events. Keep elapsed turnaround and active review minutes separate.

### Minimal API under /api/projects/{projectId}

| Method and route | Result |
|---|---|
| POST /submissions | Create stage and revision, optionally from prior manifest |
| POST /uploads and POST /uploads/{id}/complete | Initialize and finalize a private upload |
| GET /submissions/{id}/index | Return slots, pages, processing state and unmatched prior items |
| GET /files/{id}/content | Authorized byte ranges for visible-page loading |
| GET /search?q=…&submission=… | Return page, excerpt, hit geometry if available and confidence |
| POST /issues | Atomic issue, origin, references and create event |
| GET /issues/{id} | Filtered thread and available anchors, current version |
| POST /issues/{id}/commands | Reply, issue, add location, verify, resolve, reopen and withdraw |
| POST /sheet-matches/{id}/decision | Confirm or reject proposed correspondence only |
| POST /exchanges and POST /exchanges/{id}/preview | Issue workbook and stage returned changes |
| POST /exchanges/{id}/commit | Apply explicitly accepted, nonconflicting responses once |
| POST /sessions and POST /sessions/{id}/heartbeat | Start, update, pause or finish a review session |

Example request payload for a location command using illustrative identifiers:

~~~json
{"action":"add_anchor","expected_version":4,"request_id":"f86f4285-7838-45fa-bf7b-ea77a9ce5ec0",
 "submission_id":"<submission UUID>","file_id":"<immutable file UUID>","page_id":"<page UUID>",
 "kind":"pdf","purpose":"reference","label":"13311-14 §3.02.F",
 "geometry":{"space":"pdf-user","shape":"box","points":[[60,320],[520,320],[520,240],[60,240]]}}
~~~

## 5. Revision comparison

Keep submission stage and revision independent. Match unchanged file IDs first. For replaced PDFs, suggest matches by document slot, sheet identifier, title and content. Prior page order is weak evidence. Handle duplicates, splits, deleted sheets and newly added pages explicitly. If a page has moved within the PDF, resolve its new physical page. If content has shifted within a sheet, show the old and new views side by side and require a reviewer to confirm or re-pin. Matching a sheet does not confirm the point. An optional aligned overlay is visual assistance only.

A review task can have several updated regions. Show pending references before verification. Require the PM to select evidence for each affected location or document why it does not apply. Do not duplicate the issue or overwrite the original geometry. A returned Excel response without revised evidence remains pending verification.

## 6. Map and 3D

**Map first.** Configure the project site by coordinate entry, approved address lookup or a map click. Distinguish site center from issue locations. Provide a map pane with approved basemap and optional ArcGIS layers. Save independent pins as GeoJSON longitude then latitude in WGS84 with source, optional accuracy and capture time. Offer browser geolocation only on user action. Keep map service credentials server-side. Do not send sensitive coordinates to unapproved providers.

**Plan overlay later.** Use only the plan region of an appropriate site sheet. Store per-page calibration, control points, target projected CRS, units, transformation, residuals and approval. Use at least three noncollinear points for an affine fit, preferably more plus a withheld check point. Evaluate error in ground units and require project-specific acceptance. Disable automatic coordinate transfer for uncalibrated plans, schematics, sections, details, title blocks and outside the approved extent. Recheck every revised plan. A manual issue link can always connect two views without calibration.

**3D.** Start with self-contained GLB models. Use Three.js raycasting and save file revision, object identifier, object-local hit point, model units, camera position, target, up vector, projection, clipping planes and visible layers. Require stable object metadata for cross-revision matching. When missing, scope a node path to that exact file. For IFC, retain GlobalId during conversion. An origin and surveyed transform are needed for map alignment. An electrical schematic can link to a device by asset identity without having a geographic scale. If there is no model, show the available plans and sections. Label any later reconstructed model as interpretive until validated.

## 7. Spreadsheet handoff

Use a versioned template. The supplied Sheet1 uses header rows 1–10, populated rows 11–34 and a legend beginning at 36. Detect the legend rather than assuming a permanent row count. Copy row styling and adjust merges, print area, validation ranges and legend references when adding rows. The source validation ranges start at row 12 although comments start at row 11. Explicitly test first and last rows after export. Preserve the header project information, branding and notes. Store project identifiers as strings.

| Columns | Mapping |
|---|---|
| B–E | Submission label, issued number, reviewer and functional area |
| F–K | Document/specification, original sheets, revised sheets, comment, site and responsible party |
| L–N | Action A/C/D, response and responder |
| O–Q | Resolution A/D, date and final response |
| R–S | City PM verification Y/N and final action date |

Import the original 24 rows as distinct issues with raw citations. Propose candidate sheet links for review and mark them unlocated until pinned. Support semicolons and commas in sheet lists. Do not auto-assign an organization role based on a name in Excel.

For each issued workbook store the batch ID, original file hash, issue UUIDs, issue versions, issued numbers and row snapshots. Allow the PM to select the issued batch on return, or validate an approved embedded batch token. Join by batch and issued number and compare the original fields. Flag reordered and edited identifiers, duplicates, deleted rows, modified City comments, unknown issues and stale versions. Reordering alone is harmless. Stage only L–N as consultant responses. Require separate City authorization for O–S. Reject formulas in imported response cells and write user-entered text as literal strings. Preview and log all committed changes. Never export internal notes or automatically send mail.

## 8. Hardening and release checks

- Scope reads as well as writes to active project membership. Restrict EOR users to assigned issued issues and explicitly released documents. Filter events, files, register counts and search results before serialization. A direct URL grants no access. Add explicit assignment and document-release tables before external access. Test cross-project and same-project unauthorized access.
- Use server-side identity, short-lived access, TLS, protected backups and a restore drill covering manifests and objects together. Log upload, approval, response, export and credential changes. Prevent sensitive document contents from appearing in analytics and diagnostic logs. Configure retention and access with the owner.
- The starter schema covers the core relationships. Add migrations for jobs, explicit releases, per-user page progress, saved views, asset links, calibration and production grants. Add DB checks for geometry shape, role constraints and sealed-package edits. Add a full-text index and pagination. Never expose the starter SQL directly to clients.
- Test a 30-page landscape set beside a 679-page portrait manual, scanned and selectable pages, two simultaneous reviewers, a session restart, 24 and 40-row workbooks, missing sheets, a renamed sheet, moved geometry and a future revision. Check pin centers within one CSS pixel at 0°, 90°, 180° and 270°, several zoom levels, both DPR 1 and 2 and after a split-pane resize. Run actual browser and PostgreSQL tests before declaring success.

### Running the supplied checks

The PDF helper uses the actual PDF.js viewport. In a disposable Node project install pdfjs-dist@5.6.205 and pdf-lib@1.17.1 for test reproduction, then run node pdf-anchor.test.mjs. The script creates its own PDF in memory. This tests coordinate math, not actual pointer events or the browser renderer.

Run python3 check_schema.py --sqlite for a quick relational smoke test. To exercise PostgreSQL, install psycopg 3, set TEST_DATABASE_URL to a disposable empty PostgreSQL database and run python3 check_schema.py. The test creates tables and synthetic records. Do not run against a shared or production database. Only the SQLite smoke test and PDF math test were run during preparation.

### Engineering references

- [Mozilla PDF.js](https://github.com/mozilla/pdf.js) for PDF rendering and viewport conversion.
- [Esri georeferencing overview](https://doc.esri.com/en/arcgis-pro/latest/help/data/imagery/overview-of-georeferencing.html) for control points, transformations and residual error.
- [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) for defense in depth when processing uploads.
