import { useEffect, useState } from "react";
import { Search, ShieldCheck, UserPlus, Pencil } from "lucide-react";
import { api } from "./types";
export const roles = {
  pm: "Project manager",
  reviewer: "Reviewer",
  viewer: "Viewer",
  eor: "Consultant",
};
const descriptions = {
  pm: "Manage the project, its team, documents and decisions.",
  reviewer: "Create drawings, issue comments, assign work and reply.",
  viewer: "Read the project and its discussions without making changes.",
  eor: "See released files and respond to assigned, issued comments.",
  "": "No access to this project.",
};
const fresh = {
  id: "",
  display_name: "",
  username: "",
  local: true,
  manager: false,
  disabled: false,
  account_version: 0,
  roles: {} as Record<string, string>,
};
export function UsersPanel({ me, pid, oidc, refresh }) {
  const projects = me.projects.filter((p) => p.role === "pm");
  const [project, select] = useState(
    projects.find((p) => p.id === pid)?.id || projects[0]?.id || "",
  );
  const [list, set] = useState<(typeof fresh)[]>([]),
    [account, edit] = useState<typeof fresh>(),
    [q, search] = useState(""),
    [error, fail] = useState(""),
    [busy, save] = useState(false),
    [notice, say] = useState("");
  const [role, assign] = useState(""),
    [external, sso] = useState(false);
  const read = () => api("admin/users").then(set);
  useEffect(() => {
    read().catch((e) => fail(e.message));
  }, []);
  function start(user?: typeof fresh) {
    edit(user);
    assign(user?.roles[project] || "");
    sso(user ? !user.local : false);
    fail("");
    say("");
  }
  const matches = list.filter((u) =>
    (u.display_name + " " + u.username)
      .toLowerCase()
      .includes(q.toLowerCase().trim()),
  );
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!account || busy) return;
    const data = new FormData(e.currentTarget);
    const manager = data.has("manager"),
      disabled = data.has("disabled");
    if (
      manager &&
      !account.manager &&
      !confirm(
        "Grant site administrator access? This allows managing all accounts and creating projects.",
      )
    )
      return;
    if (
      disabled &&
      !account.disabled &&
      !confirm("Disable this account and sign it out of all devices?")
    )
      return;
    save(true);
    fail("");
    try {
      await api("admin/users", {
        ...Object.fromEntries(data),
        manager,
        disabled,
        id: account.id,
        account_version: account.account_version,
        oidc: external,
        project_id: project,
        previous_role: account.roles[project],
        role,
      });
      start();
      search("");
      say(account.id ? "User updated" : "User added");
      await Promise.all([read(), refresh()]);
    } catch (e: any) {
      fail(e.message);
    } finally {
      save(false);
    }
  }
  const selector = projects.length > 0 && (
    <select
      aria-label="Manage project access"
      value={project}
      onChange={(e) => {
        select(e.target.value);
        assign(account?.roles[e.target.value] || "");
      }}
    >
      {projects.map((p) => (
        <option key={p.id} value={p.id}>
          {p.title}
        </option>
      ))}
    </select>
  );
  return (
    <div className="directory">
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      {account ? (
        <form onSubmit={submit} className="stack">
          <h3>{account.id ? "Edit user" : "Add user"}</h3>
          <div className="userFields">
            <label>
              Display name
              <input
                name="display_name"
                autoFocus
                required
                maxLength={100}
                defaultValue={account.display_name}
              />
            </label>
            <label>
              {external ? "OIDC subject" : "Username"}
              <input
                name="username"
                autoComplete="off"
                required
                maxLength={255}
                disabled={!!account.id}
                defaultValue={account.username}
              />
            </label>
          </div>
          {!account.id && oidc && (
            <label>
              <input
                type="checkbox"
                checked={external}
                onChange={(e) => sso(e.target.checked)}
              />
              Use OIDC sign-in
            </label>
          )}
          {!external && (
            <label>
              {account.id ? "Reset password" : "Initial password"}
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={14}
                maxLength={512}
                required={!account.id}
                placeholder={
                  account.id
                    ? "Leave blank to keep the existing password"
                    : "At least 14 characters"
                }
              />
            </label>
          )}
          {project && (
            <section>
              <div className="userFields">
                <label>Project{selector}</label>
                <label>
                  Project role
                  <select
                    aria-label="Project role"
                    value={role}
                    onChange={(e) => assign(e.target.value)}
                  >
                    <option value="">No access</option>
                    {Object.entries(roles).map(([k, v]) => (
                      <option value={k} key={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p>{descriptions[role]}</p>
            </section>
          )}
          <div>
            <label>
              <input
                type="checkbox"
                name="manager"
                defaultChecked={account.manager}
              />
              Site administrator
            </label>
            <small>
              Manage accounts across the site and create projects. Project
              access is assigned separately.
            </small>
          </div>
          {account.id && (
            <label>
              <input
                type="checkbox"
                name="disabled"
                defaultChecked={account.disabled}
              />
              Disable account and end active sessions
            </label>
          )}
          <div className="row">
            <span />
            <button type="button" onClick={() => start()} disabled={busy}>
              Cancel
            </button>
            <button className="primary" disabled={busy}>
              {account.id ? "Save user" : "Create user"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="row">
            <div className="find">
              <Search size={17} />
              <input
                type="search"
                aria-label="Find user"
                placeholder="Find a user"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            {selector}
            <button className="primary" onClick={() => start(fresh)}>
              <UserPlus size={16} />
              Add user
            </button>
          </div>
          {notice && (
            <p className="success" role="status">
              {notice}
            </p>
          )}
          <div className="userList">
            {matches.map((u) => (
              <div key={u.id} className="row">
                <div>
                  <strong>{u.display_name}</strong> {u.id === me.id && " (you)"}
                  <small>
                    {u.username} · {u.local ? "Local" : "OIDC"}
                    {u.manager && (
                      <>
                        {" "}
                        · <ShieldCheck size={13} /> Admin
                      </>
                    )}
                  </small>
                </div>
                {u.disabled ? (
                  <small className="alert">Disabled</small>
                ) : (
                  project && (
                    <small>{roles[u.roles[project]] || "No access"}</small>
                  )
                )}
                {u.id !== me.id && (
                  <button
                    aria-label={"Edit " + u.username}
                    title="Edit user"
                    onClick={() => start(u)}
                  >
                    <Pencil size={15} />
                  </button>
                )}
              </div>
            ))}
            {!matches.length && <p>No matching users</p>}
          </div>
          <small>
            Roles apply to the selected project. Manage consultant file releases
            in Team.
          </small>
        </>
      )}
    </div>
  );
}
