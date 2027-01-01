-- ReviewDesk • PostgreSQL starter migration. Run once as migration owner.
-- IDs supplied by server (UUIDs). All project-owned references include project_id.
-- See System-Design.md for service checks, role grants and production migration tests.
BEGIN;
CREATE TABLE app_user (
 id uuid PRIMARY KEY, issuer text NOT NULL, subject_id text NOT NULL,
 display_name text NOT NULL, UNIQUE(issuer,subject_id)
);
CREATE TABLE project (
 id uuid PRIMARY KEY, title text NOT NULL, wbs text, site_label text,
 latitude double precision CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision CHECK(longitude BETWEEN -180 AND 180),
 CHECK ((latitude IS NULL) = (longitude IS NULL))
);
CREATE TABLE membership (
 project_id uuid REFERENCES project(id), user_id uuid REFERENCES app_user(id),
 role text NOT NULL CHECK(role IN ('pm','reviewer','eor','viewer')),
 active boolean NOT NULL DEFAULT TRUE, PRIMARY KEY(project_id,user_id)
);
CREATE TABLE submission (
 project_id uuid REFERENCES project(id), id uuid, stage text NOT NULL,
 revision integer NOT NULL CHECK(revision>=0), previous_id uuid,
 created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 sealed_at timestamptz, PRIMARY KEY(project_id,id), UNIQUE(project_id,stage,revision),
 FOREIGN KEY(project_id,previous_id) REFERENCES submission(project_id,id),
 FOREIGN KEY(project_id,created_by) REFERENCES membership(project_id,user_id),
 CHECK(previous_id IS NULL OR previous_id<>id)
);
-- Each file is immutable. Reuse its ID in later submissions when unchanged.
CREATE TABLE source_file (
 project_id uuid, id uuid, file_name text NOT NULL, object_key text NOT NULL UNIQUE,
 sha256 text NOT NULL CHECK(length(sha256)=64), bytes bigint NOT NULL CHECK(bytes>0),
 kind text NOT NULL CHECK(kind IN ('pdf','glb','ifc','xlsx','image')),
 processing text NOT NULL CHECK(processing IN ('quarantine','indexing','ready','failed')),
 uploaded_by uuid NOT NULL, uploaded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(project_id,id),
 FOREIGN KEY(project_id,uploaded_by) REFERENCES membership(project_id,user_id)
);
CREATE TABLE package_file (
 project_id uuid, submission_id uuid, file_id uuid, slot text NOT NULL,
 PRIMARY KEY(project_id,submission_id,file_id), UNIQUE(project_id,submission_id,slot),
 FOREIGN KEY(project_id,submission_id) REFERENCES submission(project_id,id),
 FOREIGN KEY(project_id,file_id) REFERENCES source_file(project_id,id)
);
CREATE TABLE pdf_page (
 project_id uuid, id uuid, file_id uuid NOT NULL, page_no integer NOT NULL CHECK(page_no>0),
 sheet_no text, printed_label text, title text, pdf_view jsonb NOT NULL,
 rotation integer NOT NULL CHECK(rotation IN (0,90,180,270)),
 user_unit double precision NOT NULL DEFAULT 1 CHECK(user_unit>0), plain_text text,
 PRIMARY KEY(project_id,id), UNIQUE(project_id,file_id,page_no), UNIQUE(project_id,file_id,id),
 FOREIGN KEY(project_id,file_id) REFERENCES source_file(project_id,id)
);
CREATE INDEX page_labels ON pdf_page(project_id,sheet_no);
CREATE TABLE issue (
 project_id uuid, id uuid, number integer NOT NULL CHECK(number>0),
 origin_id uuid NOT NULL, author_id uuid NOT NULL, assigned_to uuid,
 body text NOT NULL CHECK(length(trim(body))>0), functional_area text, responsible_party text,
 priority text, site text, status text NOT NULL CHECK(status IN
 ('draft','issued','resolution','verify','closed','reopened','withdrawn')),
 closure_basis text CHECK(closure_basis IN ('verified','decision')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(project_id,id), UNIQUE(project_id,number),
 FOREIGN KEY(project_id,origin_id) REFERENCES submission(project_id,id),
 FOREIGN KEY(project_id,author_id) REFERENCES membership(project_id,user_id),
 FOREIGN KEY(project_id,assigned_to) REFERENCES membership(project_id,user_id),
 CHECK ((status='closed') = (closure_basis IS NOT NULL))
);
CREATE INDEX issue_queue ON issue(project_id,status,assigned_to);
-- One thread may have any number of evidence locations. geometry contracts in design.
CREATE TABLE anchor (
 project_id uuid, id uuid, issue_id uuid NOT NULL, submission_id uuid NOT NULL,
 file_id uuid, page_id uuid, kind text NOT NULL CHECK(kind IN ('pdf','map','model')),
 purpose text NOT NULL CHECK(purpose IN ('origin','reference','revision','verification')),
 geometry jsonb NOT NULL, label text, prior_id uuid, author_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(project_id,id), UNIQUE(project_id,issue_id,id),
 FOREIGN KEY(project_id,issue_id) REFERENCES issue(project_id,id),
 FOREIGN KEY(project_id,submission_id) REFERENCES submission(project_id,id),
 FOREIGN KEY(project_id,submission_id,file_id) REFERENCES package_file(project_id,submission_id,file_id),
 FOREIGN KEY(project_id,file_id,page_id) REFERENCES pdf_page(project_id,file_id,id),
 FOREIGN KEY(project_id,issue_id,prior_id) REFERENCES anchor(project_id,issue_id,id),
 FOREIGN KEY(project_id,author_id) REFERENCES membership(project_id,user_id),
 CHECK(prior_id IS NULL OR prior_id<>id),
 CHECK((kind='pdf' AND file_id IS NOT NULL AND page_id IS NOT NULL)
    OR (kind='map' AND file_id IS NULL AND page_id IS NULL)
    OR (kind='model' AND file_id IS NOT NULL AND page_id IS NULL))
);
CREATE INDEX pins_by_page ON anchor(project_id,page_id,submission_id);
CREATE INDEX issue_locations ON anchor(project_id,issue_id);
CREATE TABLE review_event (
 project_id uuid, id uuid, issue_id uuid NOT NULL, submission_id uuid NOT NULL,
 actor_id uuid NOT NULL, event_version integer NOT NULL CHECK(event_version>0),
 action text NOT NULL, note text, visibility text NOT NULL CHECK(visibility IN ('internal','shared')),
 action_code text CHECK(action_code IN ('A','C','D')),
 resolve_code text CHECK(resolve_code IN ('A','D')),
 evidence_id uuid, changes jsonb NOT NULL, recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 request_id uuid NOT NULL, PRIMARY KEY(project_id,id),
 UNIQUE(project_id,issue_id,event_version), UNIQUE(project_id,issue_id,request_id),
 FOREIGN KEY(project_id,actor_id) REFERENCES membership(project_id,user_id),
 FOREIGN KEY(project_id,issue_id) REFERENCES issue(project_id,id),
 FOREIGN KEY(project_id,submission_id) REFERENCES submission(project_id,id),
 FOREIGN KEY(project_id,issue_id,evidence_id) REFERENCES anchor(project_id,issue_id,id),
 CHECK(action<>'verify_close' OR evidence_id IS NOT NULL)
);
CREATE TABLE sheet_match (
 project_id uuid, id uuid, old_page_id uuid NOT NULL, new_page_id uuid NOT NULL,
 state text NOT NULL CHECK(state IN ('suggested','confirmed','rejected')),
 details jsonb NOT NULL, decided_by uuid, decided_at timestamptz,
 PRIMARY KEY(project_id,id), UNIQUE(project_id,old_page_id,new_page_id),
 FOREIGN KEY(project_id,old_page_id) REFERENCES pdf_page(project_id,id),
 FOREIGN KEY(project_id,new_page_id) REFERENCES pdf_page(project_id,id),
 FOREIGN KEY(project_id,decided_by) REFERENCES membership(project_id,user_id),
 CHECK(old_page_id<>new_page_id),
 CHECK(state='suggested' OR (decided_by IS NOT NULL AND decided_at IS NOT NULL))
);
-- Snapshot the exact exchange. Keep original exported and returned files separate.
CREATE TABLE exchange_batch (
 project_id uuid, id uuid, submission_id uuid NOT NULL, file_id uuid NOT NULL,
 direction text NOT NULL CHECK(direction IN ('out','in')), parent_id uuid,
 actor_id uuid NOT NULL, recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(project_id,id), UNIQUE(project_id,submission_id,file_id),
 FOREIGN KEY(project_id,submission_id) REFERENCES submission(project_id,id),
 FOREIGN KEY(project_id,file_id) REFERENCES source_file(project_id,id),
 FOREIGN KEY(project_id,parent_id) REFERENCES exchange_batch(project_id,id),
 FOREIGN KEY(project_id,actor_id) REFERENCES membership(project_id,user_id),
 CHECK(direction='out' OR parent_id IS NOT NULL)
);
CREATE TABLE exchange_item (
 project_id uuid, batch_id uuid, external_no text, issue_id uuid NOT NULL,
 issue_version integer NOT NULL, row_snapshot jsonb NOT NULL,
 PRIMARY KEY(project_id,batch_id,external_no), UNIQUE(project_id,batch_id,issue_id),
 FOREIGN KEY(project_id,batch_id) REFERENCES exchange_batch(project_id,id),
 FOREIGN KEY(project_id,issue_id,issue_version) REFERENCES review_event(project_id,issue_id,event_version)
);
CREATE TABLE review_session (
 project_id uuid, id uuid, user_id uuid NOT NULL, submission_id uuid NOT NULL,
 started_at timestamptz NOT NULL, last_active_at timestamptz NOT NULL,
 ended_at timestamptz, active_seconds integer NOT NULL DEFAULT 0 CHECK(active_seconds>=0),
 PRIMARY KEY(project_id,id),
 FOREIGN KEY(project_id,user_id) REFERENCES membership(project_id,user_id),
 FOREIGN KEY(project_id,submission_id) REFERENCES submission(project_id,id),
 CHECK(last_active_at>=started_at AND (ended_at IS NULL OR ended_at>=last_active_at))
);
CREATE TABLE project_event (
 project_id uuid, id uuid, actor_id uuid NOT NULL, action text NOT NULL,
 changes jsonb NOT NULL, recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(project_id,id),
 FOREIGN KEY(project_id,actor_id) REFERENCES membership(project_id,user_id)
);
COMMIT;
