# Build ReviewDesk, a multiuser engineering design review web application

Build an independent, self-hostable browser application for engineers and design consultants reviewing capital projects. Implement working software with persistent files, a PostgreSQL database and real authorization. Work in the existing repository if one is supplied. Otherwise initialize a new repository. No public deployment, external document processing, email sending or real infrastructure data in source control. Use synthetic fixtures. Read the companion System-Design.md, schema.sql, check_schema.py and pdf-anchor files if available. Treat them as starting points, test them and fix gaps. Keep an implementation checklist and run the app and tests. Do not stop after a plan or a static dashboard.

## First deliverable

Make this loop work end to end before building secondary screens.

1. A project manager creates a project, assigns reviewers, opens a 90% submission and uploads a combined drawing PDF, a separate manual and a report. Validate, privately store, index and show progress. Extract page labels, sheet IDs, thumbnails and text asynchronously. Let reviewers correct the index. Never require a separate upload for each sheet.
2. An engineer opens E-4, zooms to a detail, presses P and drops a numbered pin. Draw a rectangle or arrow, type the comment, assign it and save. A second pane opens E-5, E-6 or a manual search hit without losing the first view. Add those precise locations to the SAME comment. A toolbar switches between pan, text selection, pin, box and arrow. Support keyboard navigation, Escape to cancel and undo for uncommitted markup.
3. A second authorized user follows a copied link after a server restart. Restore the exact file version, page, rotation and target, zoom to context, highlight the marker and open the thread. Select the marker to find the comment or the comment to find the marker. Keep unsaved edits safe when navigating. Show saves, failures and conflicts.
4. A consultant responds to an issued item. A PM can resolve a disagreement and separately verify an accepted change on a revised sheet. Show author, role, timestamp, previous and new values, decision reason and evidence. Keep private notes off consultant surfaces and exports. Track user-confirmed sheet completion separately from issue status and time spent.
5. Upload 90% Rev 1 with reordered pages and a shifted detail. Compare old and new side by side. Suggest sheet matches, require confirmation of changed positions and retain the original anchor forever. Provide separate queues for unanswered, resolution, pending verification and unmatched comments. Carry the same issue ID across 30%, 60%, 90%, blackline and Mylar. Do not force every project through all stages.

## Technical constraints

Use React + TypeScript, PDF.js with SVG overlays, FastAPI, PostgreSQL, private S3-compatible storage and an isolated background worker. Prefer a modular monolith with one API and one database. Provide Docker Compose for local development, migrations, health checks, a development-only identity provider or test accounts, and configurable OIDC for deployment. Keep secrets out of the client. Run tenant and role checks server-side, including file ranges, previews, search, exports and direct links. Deny by default. Use optimistic concurrency and idempotency keys. Keep originals immutable and audit events append-only. Include synthetic sample data and a documented reset command for development only.

Design for desktop engineering work. Narrow collapsible file tree on the left, large drawing canvas and tabs in the middle, collapsible comment thread on the right. Add a draggable split, back/forward view history, full screen, keyboard search and a compact issue table. Preserve each pane independently. Render only visible pages and tiles. Handle large vector drawings and scanned pages. Use page-level OCR when needed. Never rasterize a whole manual at once.

Persist coordinates in unrotated PDF user space via the current PDF.js viewport transform. Store project, submission, file version, physical page ID, geometry and an optional view rectangle. Never persist screen pixels as drawing positions. Use separate linked locations for maps and model views.

## Extend in this order after the core works

- Excel exchange. Import historical logs as unlocated issues where necessary. Use a supplied City template, retain formatting and footer, export one row per issued issue, reconcile returned rows against an immutable batch snapshot, preview conflicts and never auto-close. Support A, C and D responses, A or D resolution, blackline verification and Mylar dates. Keep the app usable without a template. Do not claim exact template compatibility until tested with an approved sample.
- Interactive map. Configure an approved basemap and optional ArcGIS layers. Support site search, manual coordinate entry and map pins attached to the same issue. Provide a synthetic local layer for offline tests. Add optional calibrated plan overlays with quality review. Never infer a real location from a schematic click.
- 3D. Upload GLB, select an object or surface, save its model revision, persistent object key, local hit point and camera, then reopen that viewpoint from the issue. Support IFC through a separate import adapter later. Do not fabricate engineering geometry from PDFs.
- Add active review sessions with pause, idle handling, correction records and per-user reporting. Provide a project summary and sign-off history. Keep AI optional and off by default.

## Acceptance and handoff

Use a synthetic 30-page plan and 679-page manual. Issue 18 should link sheets E-4, E-5 and E-6 on physical pages 23–25 to manual page 363, printed label 13311-14, paragraph 3.02.F. Use artificial geometry and text. Verify that two separate issues on those same pages remain distinct. Add tests for PDF rotation, CropBox offsets, resize, high DPI, reordered revisions, retries, simultaneous edits, unauthorized links, rejected uploads, consultant access, role restrictions, exports and recovery after restart. Include browser tests and a real PostgreSQL integration test. Do not count mocked endpoints as delivered functionality.

Return a runnable repository with setup commands, migrations, test results, screenshots of the review workspace, a short operator guide and a list of incomplete or unverified items. If a real service is unavailable, provide a local test implementation behind the same interface and identify the production dependency. Prioritize the tested upload-to-verification loop over extra features.
