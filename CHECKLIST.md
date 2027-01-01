# Delivery and validation

- [x] Starter SQLite and PostgreSQL integrity checks, including eight rejected writes.
- [x] PDF.js 6.5.438 viewport test, 336 rotation, zoom, crop and resize combinations. The original pinned PDF.js triggered an npm security advisory.
- [x] Real PostgreSQL integration with both database chunks and SeaweedFS S3. Tested range reads, blocked links, invalid uploads, releases, consultant privacy, OCR, duplicate requests, concurrent edits, verification, immutability and Excel conflicts.
- [x] Chrome pointer capture within one CSS pixel, split references, undo, arrow, manual search and issue creation. Restarted the API and reopened the rotated deep link in a different account at DPR 2.
- [x] Synthetic 30-page plan, 679-page manual and three-page report. Issues 18 and 19 retain distinct IDs and four locations each. E-4 moves from page 23 to 24 on revision.
- [x] TypeScript and Vite build, npm audit, Docker image build and local Compose services.
- [x] Chrome reopened a link after both Compose services restarted. A separate browser run confirmed consultant D, PM resolution A, new submission, E-4 match, re-pin, verification and retention of the original anchor.
- [x] Synthetic 24-row and 40-row Excel exchange with footer merges, row heights, print areas, first and last row validations and leading zeros.

- [x] Production-mode local Docker test with an empty PostgreSQL database, sign-in gate, first manager login and worker indexing of all 712 synthetic pages. Hosted verification is separate.

- [x] Desktop review, filtered comments log, Excel export, return preview and selective historical import in Chrome. Confirmed mobile reference search and issue details at 390 px.

- [x] Chrome tested panel resizing, persistence, docking, focus and reset, desktop and phone drawing edits, terminal tracking after rotation, undo, redo, saving, reopening, and unsaved tab recovery.
- [x] Project-scoped sheet API with conflict, invalid reference, malformed drawing, and authorization tests. Verified synthetic SVG, I/O CSV, DXF geometry and PDF output. DXF validation used an independent parser. Testing in specific third-party CAD packages remains open.

- [x] Two Chrome accounts tested user creation, role changes, closing and reopening workspaces and drawings, split persistence and side swaps, whole-sheet, CAD and review comments, quoted replies, preview and automatic refresh.
- [x] PostgreSQL tests cover account access checks, stale edits, session revocation, password reset, disabled sign-in, removal, admin promotion, cross-thread quote rejection and consultant privacy.

- [x] Project portfolio, milestone history, WBS and description search, role-based field visibility and stale edit rejection.
- [x] Independent same-file PDF tabs, freehand, callout, revision cloud, electrical symbol, CAD placement, undo and redo, rotated text, saved markup and original, complete and single-page downloads.
- [x] PostgreSQL tests for invalid page references, invalid geometry, retry deduplication, author and PM access, version conflicts and consultant isolation.

## Pilot limitations

- The importer recognizes a Legend row or the combined Reviewer Functional Area and Action Codes footer. Historical imports preserve source fields without inferring drawing positions. A supplied workbook passed local preview and an in-memory template growth check. Print fidelity, branding, formulas and other workbook variants still need owner review.
- The offline map and GLB point selection passed a Chrome smoke test. Overlay approval, rejected control error, role checks, time corrections, sheet completion and sign-off were exercised via the API. Remote tile providers, address geocoding and field accuracy have not been verified. Plan overlays are thumbnail previews. Model support is limited to self-contained GLB without extensions, a perspective camera and per-file node paths. No IFC adapter, cross-model remapping or external textures.
- The worker applies format and resource checks. It does not provide antivirus scanning or a network sandbox. Uploads are single multipart requests. Navigation waits for indexing to finish. Failed files cannot be replaced in place. OCR is English and sheet naming is heuristic. Large-file concurrency, memory ceilings, hostile documents and all browser rotation/DPR combinations need further qualification.
- Comparison suggests a unique same-slot sheet label, otherwise asks for manual selection. Match confirmation is saved as a new linked location. No visual registration, automatic coordinate transfer, duplicate consolidation or separate rejection history. Unmatched is based on the latest submission. Search returns page excerpts without text hit rectangles.
- Project-level operations use application checks and PostgreSQL constraints. Separate migration/runtime database grants, full database-side workflow transition enforcement, organizational OIDC acceptance, independent backup/restore drill, retention controls and operational load tests remain outstanding. Use synthetic content until those controls are approved. No email, AI or external document processing.
- Model, map, session timing and sign-off screens need broader browser coverage. Workbook reconciliation and role enforcement were exercised at the API level. Session idle handling relies on client heartbeats with server-side elapsed time caps. Discussions use polling. Live push and persistent document bookmarks are outside this release.
