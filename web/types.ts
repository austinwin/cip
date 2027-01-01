export type Point = [number, number];
export type Anchor = {
  id?: string;
  issue_id?: string;
  purpose?: string;
  submission_id: string;
  file_id?: string;
  page_id?: string;
  kind?: string;
  prior_id?: string;
  label: string;
  geometry: {
    space?: string;
    rotation?: number;
    shape?: string;
    points?: Point[];
    [key: string]: any;
  };
};
export type View = {
  page_id?: string;
  file_id?: string;
  submission_id: string;
  zoom: number;
  rotation: number;
  focus?: Anchor;
  kind?: string;
  center?: Point;
};
export type Page = {
  id: string;
  file_id: string;
  page_no: number;
  sheet_no?: string;
  printed_label: string;
  ocr: boolean;
};
export type Issue = {
  id: string;
  number: number;
  body: string;
  version: number;
  status: string;
  author_id: string;
  assigned_to: string;
  functional_area: string;
  created_at: string;
  origin_id: string;
  closure_basis?: string;
};
export type FileInfo = {
  id: string;
  submission_id: string;
  slot: string;
  processing: string;
  kind: string;
  pages: number;
  file_name: string;
  error?: string;
  releases: string[];
};
export type Workspace = {
  role: string;
  pages: Page[];
  files: FileInfo[];
  issues: Issue[];
  anchors: Anchor[];
  events: any[];
  completed: any[];
  members: any[];
  corrections: any[];
  sessions: any[];
  submissions: any[];
  layers: Record<string, string>;
  overlays: any[];
  history: any[];
};
export const uid = () => crypto.randomUUID();
export async function api(url: string, data?: any) {
  const form = data instanceof FormData;
  const response = await fetch("/api/" + url, {
    method: data ? "POST" : "GET",
    headers: {
      "X-Review": "1",
      ...(!form && { "Content-Type": "application/json" }),
    },
    body: data ? (form ? data : JSON.stringify(data)) : undefined,
  });
  if (!response.ok) {
    const msg = await response.json().catch(() => ({}));
    throw Error(
      typeof msg.detail === "string"
        ? msg.detail
        : "Request failed (" +
            response.status +
            "). Check inputs or sign in again.",
    );
  }
  return response.json();
}
export const label = (p?: Page) => p?.sheet_no || p?.printed_label || "—";
export const badge = {
  issued: "Unanswered",
  resolution: "Resolution",
  verify: "Pending verification",
  closed: "Closed",
  withdrawn: "Withdrawn",
  draft: "Draft",
  reopened: "Reopened",
};
