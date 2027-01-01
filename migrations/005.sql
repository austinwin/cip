ALTER TABLE app_user ADD disabled boolean NOT NULL DEFAULT false,
                     ADD account_version integer NOT NULL DEFAULT 1;
CREATE TABLE account_event (
 id uuid PRIMARY KEY, actor uuid NOT NULL REFERENCES app_user(id),
 target uuid NOT NULL REFERENCES app_user(id), changes jsonb NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON account_event
 FOR EACH ROW EXECUTE FUNCTION protect();
