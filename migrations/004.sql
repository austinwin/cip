CREATE TABLE design_sheet (
    project_id uuid REFERENCES project(id),
    id uuid NOT NULL,
    title text NOT NULL,
    version integer NOT NULL CHECK (version>0),
    content jsonb NOT NULL,
    updated_by uuid NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (project_id,id),
    FOREIGN KEY (project_id,updated_by) REFERENCES membership(project_id,user_id)
);
CREATE INDEX design_listing ON design_sheet(project_id,updated_at DESC);
