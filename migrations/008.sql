CREATE TABLE imported_comment (
  project_id uuid NOT NULL,
  submission_id uuid NOT NULL,
  source_key text NOT NULL,
  issue_id uuid NOT NULL,
  PRIMARY KEY(project_id,submission_id,source_key),
  FOREIGN KEY(project_id,submission_id) REFERENCES submission(project_id,id),
  FOREIGN KEY(project_id,issue_id) REFERENCES issue(project_id,id)
);
