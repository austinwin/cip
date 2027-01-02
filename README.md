# ReviewDesk

Review combined  drawing sets, manuals and reports in a shared project register. Each marker cites its original submission, immutable file and physical page. The example project uses invented equipment, drawings and coordinates.

![Drawing review](docs/workspace.png)

[Sign-in screen](docs/signin.png) · [Comments log](docs/comments.png)

## Local setup

Use Docker Compose with about 2 GB available. Run these commands from the repository root.

```sh
docker compose -p reviewdesk-dev up -d --build
docker compose -p reviewdesk-dev ps
curl -f http://127.0.0.1:8000/health
```

Open [localhost](http://127.0.0.1:8000). Use **pm**, **reviewer**, **eor** or **viewer** with password **local-review** in this local installation only. The web port is loopback-only. The PostgreSQL and SeaweedFS containers have persistent named volumes. Never expose this configuration or reuse a development database for production.

To erase **only the disposable local development installation**, run `docker compose -p reviewdesk-dev down -v` and repeat setup. Omit `-v` to retain all data.

## Project portfolio

After sign-in, **Projects** lists the projects available to you. Search by title, description, WBS number, fund or manager. Filter by stage and sort by title, WBS, budget or open comments. Totals follow the visible rows. The budget total includes recorded USD amounts only. Click a row to open Review. Use the ReviewDesk logo or **All projects** in the project selector to return.

[Portfolio](docs/portfolio.png) · [Milestone history](docs/timeline.png)

Open **Details** to see project information and a timeline of submissions and milestones. Project managers can edit the project, select a lead from the active project managers, and record historical milestones with dates and notes. Saving a milestone adds a permanent event. The stage follows the latest submission unless a project manager sets a portfolio stage. Consultants see released or assigned submission activity and their own open count. Funding, description, manager assignments and custom milestone notes are internal.

## Arrange the workspace

[Issue register docked on the right](docs/docked.png) · [Floating register](docs/floating.png)

Drag a workspace tab, a file tab, or a panel header or tab into the middle of the window to float it. Move it with the dotted grip and resize from the lower right. Double-click the floating title bar to maximize or restore. Drop near a highlighted edge or choose one of the four dock icons to split horizontally or vertically. **Return to tabs** puts the view back in the main area.

For two monitors, choose **Open in separate window** on the floating title bar and drag the browser window to the other display. You can also drag a tab past the browser edge, use the project tab strip’s **+** menu, the file’s pop-out arrow or the panel’s **New window** action. Allow pop-ups for ReviewDesk if prompted. Keep the original project tab open. Closing a child window brings its contents back as an in-app float.

Layout is saved automatically for this project, account and browser. A reload restores window contents as in-app floats. Use the pop-out arrow to request the previous external position and size again. Browser and OS rules determine the final display, size and position. Save unfinished edits before refreshing or leaving the project.

Use **Layout** in Review to show Documents, Issue details, Issue register, Open views or Activity. Drag a pane header or its tab toward a highlighted edge of the drawing area. Release over the left, right, top or bottom target to dock it there. Drop on another docked panel to group them as tabs. The blue preview shows the destination before you release. Drag over another floating panel to snap alongside it. Hold Alt or Option to ignore panel targets, or press Escape to cancel the drag. The chevron on a pane offers keyboard-accessible placement commands. Use **+** on a pane to add another tab or bring a pane over from another edge. The × closes that view and leaves its data intact. The upper-right chevron collapses the Review ribbon. Choose **Tools** to expand it.

Scroll over a PDF to zoom about the pointer. Drag the sheet or its surrounding canvas in Pan mode to reposition the page. Click the zoom percentage to fit. Each split drawing tracks its own viewport. Hold the middle mouse button and drag to pan, even with another tool selected. This also works in Design, the site map and the 3D viewer.

**Rotate** turns the sheet 90° clockwise. Click **Save** beside the angle in the page footer to remember the rotation for this page in this browser. **Reset** clears that preference. In **Export PDF**, enable **Apply my saved page rotations** to include those orientations in an annotated copy. Original downloads stay unchanged.

Click a numbered PDF marker to open its issue. Project managers and reviewers can drag a pin, box or arrow within the page. Dropping a saved marker records a versioned move. Original anchors, files and links are preserved. Draft markers move within the unsaved draft. Save or clear pending replies and drafts before moving saved markers. Closed or withdrawn issues, whole-sheet comments and verification evidence stay fixed.

Close **Review**, **Design** or **Comments log** with its ×. Use **+** in the tab strip to reopen a workspace or choose **Reset tabs**. Closing Design keeps its unfinished edits in the current browser tab. Save before leaving the browser. Tabs, panel sizes and splits are remembered per project and user. Following an issue link opens Review directly.

On screens at least 840 pixels wide, use **Split tabs** beside **+** to choose a second workspace. Click either side to direct shortcuts there. Drag the divider, use **Swap panes**, or choose **End split** to keep the focused side. Narrower windows show one workspace at a time. Use **Split** inside Review for two document views. Close either drawing with × and use **Split** again to bring it back. Closing the only drawing leaves **Reopen drawing** available.

[Review and Design side by side](docs/split.png)

Drag the divider beside a panel to resize it. Keyboard users can focus a divider and press the arrow keys. Double-click a divider or press Home to reset its size. Use **Layout** to reopen a panel, swap sides, put the issue register above the drawings, or focus on the canvas. **Reset layout** restores the default arrangement for the current screen size. Review and Design remember their own panel settings in this browser, separately for each user and project. On smaller screens the side panels open one at a time.

Use **Duplicate file tab** beside a PDF sheet to keep multiple views of the same document open, or use the plus beside any page in Documents. Each tab has its own position, zoom, rotation and navigation history. Each side of a split has its own tabs. Use the curved arrow to reopen a closed tab. Open PDF views are remembered in this browser. Back/forward history and closed tabs last until the workspace is unloaded.

## Mark up a PDF

![Review markup](docs/markup.png)

[Editing an existing rectangle](docs/editing.png)

Press **V** or click **Select markup** and select an annotation. You can also double-click an annotation while panning or choose **Markup → Edit**. For overlapping marks, choose the pencil in **Marks**. Drag to reposition, drag a handle to adjust size or endpoints, or change text, color, width or symbol in the properties row. Choose **Apply edit**, **Cancel** or **Revert edit**. Use **Delete**, Backspace or the red trash button on the selection to remove it. **Undo** in the properties row or ⌘/Ctrl+Z in Edit restores the removed annotation during this session. Deleting only affects the saved markup layer. It leaves issued comments and source documents intact. In Design select an object and use Delete or Backspace, then save the design. Reviewers can change their own annotations and project managers can edit any. Concurrent updates are version-checked. Save or cancel before switching tools. Use Design to edit the original CAD entities. A placed snapshot keeps its original drawing content.

Open a sheet and choose **Markup**. Project managers and reviewers can draw freehand, highlight, place a text note, drag a callout from its target, add lines, arrows, rectangles, ellipses and revision clouds, and label dimensions. Enter the dimension and units yourself. Dimensions on a PDF are labels and have no scale calibration.

Choose **Symbol** for an electrical component, or **CAD drawing** to select a saved Design sheet and drag a box for its placement. This inserts a snapshot of the saved version, so subsequent design edits leave the markup unchanged. Choose a color and stroke width. Use **Marks** to review authors and remove annotations. Reviewers can remove their own marks. Project managers can remove any. Undo and redo operate on the current page. Markup is stored against the project, submission, file and physical page, including on already sealed submissions. Internal viewers can see markup. Consultants do not receive this layer.

Use **Export PDF** for the unchanged upload, a marked copy of the entire file, or just the current sheet. You can include numbered non-draft locations. This export contains no discussion transcript. The browser draws a transparent image of the markup over the original page content, preserving the original PDF text and vectors. The added layer has a maximum long edge of 4,096 pixels and is not editable as native PDF annotations. Keep the original for signatures. Check the copy before sharing. Large exports need enough browser memory for the entire PDF.

## Accounts and roles

Site administrators open **Manage users** via the shield beside their profile or through **Account**. Choose **Add user**, enter a display name and a local username with an initial password of at least 14 characters, or use an OIDC subject when configured. Choose a project you manage and a role. **No access** leaves that project unavailable. Edit a user to grant access to another project, change a role, disable or reactivate the account, or reset a local password. Use **Account** to change your own password.

| Access | Capabilities |
| --- | --- |
| Site administrator | Manage accounts and create projects. Assign project access separately. |
| Project manager | Manage the team and files, design, review, resolve and verify work. |
| Reviewer | Design, create issues, assign work and discuss comments. |
| Consultant | View released files and reply to assigned, issued comments. Use **Team** to release files. |
| Viewer | Read the project and its internal discussions. |

Changing administrator status, disabling an account or resetting a password revokes that user's sessions. Project role checks run on each request. Account changes and project access changes have separate audit records.

## Conversations

On desktop, use **Documents** and **Comments** at the bottom of the same panel to switch between sheets and the comment list. Use **Layout → Comments** to reopen it. Search for an ID, reviewer, sheet, response or attached filename. Filter to the current sheet, imported comments, attachments or a status. **Table** opens the full Comments log with sortable column headers. Selecting an issue opens its thread and any linked drawing.

Use **Attach files** before posting a comment, reply, note or review decision. Each post accepts five files up to 10 MiB each and 20 MiB combined. Click a filename to preview or download it. Preview supports PDF, PNG, JPEG, UTF-8 TXT and CSV, and XLSX. Text previews show the first 100,000 characters. Spreadsheet previews show values from the first ten worksheets, 60 rows and 20 columns, up to 160 characters per cell. Formulas are omitted. Selected files are held in memory until posting. Reattach them after a reload. Submitted files are stored in PostgreSQL with their immutable event. Draft and private note files remain internal even after issuance. Shared files are available to the assigned consultant while the issue is issued to them.

Project managers can use **Excel → Import history** with up to ten XLSX files per batch, 30 MiB combined. Check the header cell and eligible and excluded counts for **every** sheet, including hidden sheets. For an unrecognized or incorrect column, enter the comment header address (for example I10) and preview again. Select the rows to import as drafts. The importer reads one comment column per sheet and preserves nonempty values from other columns in the event history. For multiple comment columns, repeat with the other header selected. Formula and error cells in the selected column require review. Excel cell annotations and threaded Excel conversations are outside this import. Identical workbooks cannot import the same cell twice on a submission. Check edited copies and overlapping logs for duplicates. A draft records its workbook, sheet and cell. Exact unique indexed sheet references can be opened without creating a verified location. Use **Add** to link confirmed evidence.

Use **Comment** in Review for a whole sheet or the entire review. On a saved Design sheet, choose **Comment** to discuss that drawing. Open the speech bubble on a sheet to see its threads. A CAD comment records the title and version when posted. Its link opens the current drawing. Use **New issue** for precise pins, rectangles or arrows. Each new comment enters the issue register and the Comments log, where you can search replies and filter by location.

Select the reply arrow on a message to quote it. Click a quote to return to the original message. Use **Write** and **Preview** for plain text, then **Comment** or Ctrl/⌘ + Enter. **Private note** and replies to internal notes are internal. The active workspace checks for new activity every ten seconds while idle. When editing a reply, use **Load new activity** to review incoming changes before submitting.

[Conversation and quoted replies](docs/discussion.png)

## Design

Project managers and reviewers can create separate editable sheets under **Design**. Try the fictional pump station or PLC control example under **Sheet tools**. A saved sheet belongs to the project. It does not modify or issue any submission.

![Electrical drawing workspace](docs/design.png)

- Pick a component in **Symbols** and click to place it. Select an object to change its label, position or layer under **Properties**. Use the millimeter fields for precise coordinates.
- Choose **Wire** and click two terminal dots to connect components. Move or rotate one to check that its wire follows. Drag an endpoint to reconnect, or flip the elbow under Properties. A crossing alone creates no connection.
- Draw lines, rectangles, circles and dimensions by dragging or choosing two points. Hold Shift to constrain a line or dimension to an axis. Hold Alt to bypass grid and terminal snapping. Pan with the hand tool or middle button. The mouse wheel zooms around the pointer.
- Use **V** to select, **W** for wire, **L** for line, **R** to rotate, Delete to remove, and Esc to cancel. Arrow keys move by 10 mm, Shift with an arrow moves by 1 mm. Ctrl or Cmd with D duplicates, Z undoes, Shift+Z redoes and S saves.
- **Save** writes the sheet to PostgreSQL. Saving checks the version and refuses a stale overwrite. Choose **Save a copy** to preserve conflicting edits. Unsaved edits are cached in this tab until sign-out or browser tab closure. The version number tracks the latest save. Keep copies of any milestones you want to retain.

![PLC signal map and I/O schedule](docs/controls.png)

The I/O schedule lists digital and analog input and output symbols and their directly linked devices. Select a row to edit the channel. Download the schedule as CSV. It includes hidden layers. The graphical exports include visible layers only.

**SVG** retains vector artwork. **Print / PDF** uses the browser print dialog with the drawing fitted to a landscape page. **DXF** exports model geometry in millimeters with layers and text. Device outlines and dimension graphics are flattened to line segments. Native DWG editing, symbol standards certification, protection calculations, automatic circuit checks and PLC execution are outside this drafting tool. Review all designs with a qualified engineer before use.

## Operator walkthrough

1. As PM, choose **Load synthetic review** on the welcome screen or under the plus beside the project menu. Let the worker index 30 drawings, 679 manual pages and three report pages. Choose **Load issues 18 & 19**. In development this also assigns both items to the sample consultant and releases the example files. On a hosted installation add accounts under **Project team**, assign each issue and explicitly release each required file there.
2. For your own test project use **Create project**, specify a stage and upload a combined PDF per slot using the upload button. Slot names must be unique within a submission. Uploads are limited to 200 MiB and PDFs to 5,000 pages. Processing and retry state appear beside the file. Use the pencil next to a selected page to correct the index. Sealing freezes the manifest. Open another submission for a replacement and carry forward only unchanged slots.
3. Select E-4, zoom and press **P** to pin. Draw additional rectangles or arrows before saving. Use **/** for full text or label search and the arrow keys for pages. Open a search result alongside the drawing. Drag the divider to resize. Escape cancels the current tool, Ctrl/Cmd+Z removes the last unsaved location. The draft stays in the browser tab until saved, discarded or signed out.
4. Choose a discipline and assignee, then save a draft or issue the comment. Use **Add** in the thread to attach more locations. The icon beside each location copies its precise link. Select a marker, register row or location to navigate. Refresh to review a version conflict before retrying. **Mark reviewed** is personal and independent of verification.
5. Consultants only see their assigned issued work and released files. They can reply or respond A, C or D. A enters verification. C and D require a PM decision with a meeting date and reason. Resolution D closes by decision. Use private notes for internal discussion.
6. Under the stage menu create 90% Rev 1 and select the synthetic reordered drawings option. Keep the Drawings carry box clear. After indexing, use **Compare revised sheet** on E-4. Inspect the proposed match on physical page 24, place the replacement pin and confirm. Repeat for other affected regions. Verification requires a confirmed new location and an explanation for outstanding references. Mylar recording and sealed-package approval are separate actions. The register retains IDs across arbitrary stages.
7. Use **Excel exchange** to download one row per issued item. Keep the UUID in the filename. Preview returns against that batch on the same submission and apply only reviewed L–N responses. For older workbooks use **Import history**, preview the rows and select the comments to create as unlocated drafts. The standard combined log uses B11 through S for its first row. Other logs can use their own comment header cells. Original reviewers, references and responses stay in the internal history. They do not assign people or authorize decisions. Use **Project summary** for activity, time corrections and sign-off history. Start and pause the clock explicitly.
8. **Site map** uses an offline synthetic layer with manually entered WGS84 positions. Upload self-contained GLB files, orbit, double-click a surface and add it to the draft. Object paths only identify objects within the exact uploaded model.
9. Use **Comments log** to search across submissions. Enter an exact issue ID such as `#18`, a sheet reference or a name. Filter by area and status. Switch between **Review**, **Responses** and **Resolution** without losing the filters. Select a row to open the issue and its linked drawing.

![Comments log](docs/comments.png)

![Drawing and manual](docs/references.png)

![Verification on reordered drawings](docs/verification.png)

## Configuration and operations

Build the root Dockerfile, provide PostgreSQL through `DATABASE_URL`, and terminate HTTPS at the reverse proxy. The container honors `PORT` (default 8000). Keep `REVIEW_DEV` unset. For an independent installation, set a random `ADMIN_PASSWORD` of at least 16 characters for the first boot, remove it once initialized and change it under the admin profile. The Ngoi deployment uses a detached signature to verify its random initial password on the first admin login to an empty database. The public verification key and signature cannot be used to sign in. Set ADMIN_PASSWORD for other installations and reject unrecognized Host headers at the proxy. There is no open registration. The initial manager provisions other accounts. PM membership on an existing project is distinct from instance account creation.

Use `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` and the absolute HTTPS `OIDC_CALLBACK` ending in `/oidc/callback` to enable OIDC. Pre-register each issuer subject through Project team. Use a private bucket with `S3_ENDPOINT`, `S3_BUCKET`, AWS credentials and region as required by the provider. Without that configuration, the same file interface uses private PostgreSQL chunks. Do not switch stores without migrating the objects. Back up database and bucket together and test restoration in isolation.

Startup runs schema.sql and ordered migrations once under a PostgreSQL advisory lock. Run `python core.py` to migrate explicitly. A single container starts the web and worker processes together. For separate containers set `WEB_ONLY=1` on web and run `python worker.py` separately. The worker uses database leases, up to three attempts, a parser subprocess and local Tesseract. Check `/health` for database reachability and worker logs for extraction failures. An API health check alone does not establish worker health.

### Optional site layers

Set `MAP_LAYERS` to a JSON object on the server. Each layer has a short name, an operator-approved HTTPS raster tile URL and attribution. An example using a placeholder host is `{"Plans":{"url":"https://example.invalid/MapServer/tile/{z}/{y}/{x}","attribution":"Example"}}`. Use Web Mercator XYZ tile numbering. ArcGIS cached raster tiles are supported. Only names and attribution are exposed to the client. Each enabled layer receives tile coordinates via the server. Leave this unset for fully offline review.

For a surveyed site plan, the PM selects an indexed sheet in Site map and enters a plan region and four control pairs. Coordinates are unrotated PDF user units followed by longitude and latitude. The server fits an affine transformation using the first three controls in Web Mercator, checks the withheld point against the PM's ground-distance threshold and records approval with the exact file and submission. Select the approved overlay to show the cropped thumbnail. It is a low-resolution visual cross-check only. No schematic is automatically mapped.

## Tests

For native development use Node 24, Python 3.13+, PostgreSQL and Tesseract with English data. Run from the repository root with a disposable database.

```sh
npm ci
npm test
npm run build
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt pytest
python check_schema.py --sqlite
createdb review_schema
TEST_DATABASE_URL=postgresql:///review_schema python check_schema.py
createdb review_integration
TEST_DATABASE_URL=postgresql:///review_integration python -m pytest -q tests
```

Run the browser suite in Chrome against a **fresh** development Compose instance. The test writes synthetic data, screenshots and a temporary link.

```sh
export TEST_SITE=http://127.0.0.1:8000
npm run browser
docker compose -p reviewdesk-dev restart web worker
# Once /health returns 200
npm run browser -- resume
node tests/workbench.mjs
node tests/decision.mjs
node tests/excel.mjs
node tests/design.mjs
node tests/spatial.mjs
node tests/collaboration.mjs
node tests/portfolio.mjs
node tests/floating.mjs
```

For native serving use a third fresh database, set `DATABASE_URL` and `REVIEW_DEV=1`, run `python core.py`, then run `uvicorn main:app --port 8517` and `python worker.py` in separate terminals with the same environment.

See [delivery checklist](CHECKLIST.md) for acceptance coverage and known gaps. The [brief](Codex-Build-Prompt.md) and [design](System-Design.md) describe the target. Identifying pilot details were removed from the design before publication.
