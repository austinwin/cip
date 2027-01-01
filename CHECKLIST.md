# Delivery and validation

- [x] Starter SQLite and PostgreSQL integrity checks, including eight rejected writes.
- [x] PDF.js 6.5.438 viewport test, 336 rotation, zoom, crop and resize combinations. The original pinned PDF.js triggered an npm security advisory.
- [x] Real PostgreSQL integration with both database chunks and SeaweedFS S3. Tested range reads, blocked links, invalid uploads, releases, consultant privacy, OCR, duplicate requests, concurrent edits, verification, immutability and Excel conflicts.
- [x] Chrome pointer capture within one CSS pixel, split references, undo, arrow, manual search and issue creation. Restarted the API and reopened the rotated deep link in a different account at DPR 2.
- [x] Synthetic 30-page plan, 679-page manual and three-page report. Issues 18 and 19 retain distinct IDs and four locations each. E-4 moves from page 23 to 24 on revision.
- [x] TypeScript and Vite build, npm audit, Docker image build and local Compose services.

## Pilot limitations

- No approved City workbook was supplied. The optional template path requires sufficient styled rows before a visible Legend marker. It cannot expand arbitrary merged footers or certify exact branding, formula or validation preservation. No 24/40-row City acceptance run. Historical import retains raw citations without inferred positions.
- The map is an offline coordinate tool. Configurable external basemaps, ArcGIS, address geocoding and calibrated plan overlays are pending. Model support is limited to self-contained GLB without extensions, a perspective camera and per-file node paths. No IFC adapter, cross-model remapping or external textures.
- The worker applies format and resource checks. It does not provide antivirus scanning or a network sandbox. Uploads are single multipart requests. Navigation waits for indexing to finish. Failed files cannot be replaced in place. OCR is English and sheet naming is heuristic. Large-file concurrency, memory ceilings, hostile documents and all browser rotation/DPR combinations need further qualification.
- Comparison suggests a unique same-slot sheet label, otherwise asks for manual selection. Match confirmation is saved as a new linked location. No visual registration, automatic coordinate transfer, duplicate consolidation or separate rejection history. Unmatched is based on the latest submission. Search returns page excerpts without text hit rectangles.
- Project-level operations use application checks and PostgreSQL constraints. Separate migration/runtime database grants, full database-side workflow transition enforcement, organizational OIDC acceptance, independent backup/restore drill, retention controls and operational load tests remain outstanding. Use synthetic content until those controls are approved. No email, AI or external document processing.
- Excel, model, map, session timing and sign-off screens need broader browser coverage. Workbook reconciliation and role enforcement were exercised at the API level. Session idle handling relies on client heartbeats with server-side elapsed time caps. No live collaboration push or persistent per-user bookmarks.
