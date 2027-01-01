"""PM-reviewed affine previews. No point assignment or remote lookup from a plan."""

import math, os, json
from core import one, need
from issues import point, require_text

layers = json.loads(os.getenv("MAP_LAYERS", "{}"))


def project(x, y):
    return [x, math.degrees(math.asinh(math.tan(math.radians(y))))]


def calibrate(c, p, d):
    row = one(
        c,
        """select pdf_view,rotation from pdf_page pg join package_file pf using(project_id,file_id)
 join source_file sf on sf.project_id=pg.project_id and sf.id=pg.file_id
 where pg.project_id=%s and pg.id=%s and pg.file_id=%s and pf.submission_id=%s and sf.processing='ready'""",
        p,
        d["page_id"],
        d["file_id"],
        d["submission_id"],
    )
    need(row)
    xmin, ymin, xmax, ymax = row["pdf_view"]
    controls = d["controls"]
    need(
        len(controls) == 4 and all(point(q, 4) for q in controls),
        "Enter four PDF X,Y, longitude, latitude control rows",
        422,
    )
    need(
        all(
            xmin <= x <= xmax
            and ymin <= y <= ymax
            and -180 <= lon <= 180
            and -85 <= lat <= 85
            for x, y, lon, lat in controls
        ),
        "Controls outside bounds",
        422,
    )
    need(
        len({tuple(q[:2]) for q in controls}) == 4,
        "Check point must be independent",
        422,
    )
    region = d["region"]
    need(
        point(region, 4)
        and xmin <= region[0] < region[2] <= xmax
        and ymin <= region[1] < region[3] <= ymax,
        "Invalid plan crop",
        422,
    )
    (x0, y0, *_), (x1, y1, *_), (x2, y2, *_), (cx, cy, clon, clat) = controls
    det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    need(abs(det) > 1e-6, "Collinear controls", 422)
    a, b, e, target = [project(lon, lat) for _, _, lon, lat in controls]
    need(
        abs((b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0])) > 1e-16,
        "Degenerate map controls",
        422,
    )

    def fit(x, y):
        u = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / det
        v = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / det
        return [a[k] + u * (b[k] - a[k]) + v * (e[k] - a[k]) for k in range(2)]

    error = math.dist(fit(cx, cy), target) * 111319.49079 * math.cos(math.radians(clat))
    need(0 < float(d["tolerance"]) <= 1000, "Choose a tolerance in metres", 422)

    def normalized(x, y):
        u, v = (x - xmin) / (xmax - xmin), (ymax - y) / (ymax - ymin)
        for _ in range(row["rotation"] // 90):
            u, v = 1 - v, u
        return [u, v]

    corners = [(xmin, ymax), (xmax, ymax), (xmax, ymin), (xmin, ymin)]
    corners.sort(key=lambda q: normalized(*q)[::-1])
    u, v = normalized(*region[:2])
    r, t = normalized(*region[2:])
    return dict(
        corners=[fit(*q) for q in corners[:3]],
        clip=[min(u, r), min(v, t), abs(u - r), abs(v - t)],
        residual=error,
        crs="EPSG:3857",
        accepted=error <= float(d["tolerance"]),
    )


def approve(c, p, d):
    fit = calibrate(c, p, d)
    need(
        fit["accepted"] and d.get("is_site_plan") is True,
        "Check point exceeds tolerance or plan type unconfirmed",
        422,
    )
    require_text(d["note"])
    return fit
