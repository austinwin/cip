ALTER TABLE project ADD description text NOT NULL DEFAULT '',
  ADD fund text NOT NULL DEFAULT '', ADD budget numeric(16,2) CHECK(budget>=0),
  ADD lead_id uuid REFERENCES app_user, ADD portfolio_stage text,
  ADD profile_version integer NOT NULL DEFAULT 1;

CREATE TABLE pdf_markup (
 project_id uuid, id uuid, submission_id uuid NOT NULL, file_id uuid NOT NULL, page_id uuid NOT NULL,
 author_id uuid NOT NULL, geometry jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 removed boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(project_id,id),
 FOREIGN KEY(project_id,submission_id,file_id) REFERENCES package_file(project_id,submission_id,file_id),
 FOREIGN KEY(project_id,file_id,page_id) REFERENCES pdf_page(project_id,file_id,id),
 FOREIGN KEY(project_id,author_id) REFERENCES membership(project_id,user_id)
);
CREATE INDEX markup_document ON pdf_markup(project_id,submission_id,file_id,page_id);
