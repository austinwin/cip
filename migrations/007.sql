-- Bounded evidence is committed and backed up with its immutable review event.
CREATE TABLE review_attachment (
  project_id uuid NOT NULL,
  id uuid NOT NULL,
  event_id uuid NOT NULL,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 4),
  filename text NOT NULL,
  media_type text NOT NULL,
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 10485760),
  PRIMARY KEY (project_id,id),
  UNIQUE (project_id,event_id,position),
  FOREIGN KEY (project_id,event_id) REFERENCES review_event(project_id,id)
);
