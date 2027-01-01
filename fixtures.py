"""Generate original, non-geographic engineering fixtures."""

from io import BytesIO
from reportlab.pdfgen.canvas import Canvas


def synthetic(slot, revision=0):
    plan = slot == "Drawings"
    stream = BytesIO()
    c = Canvas(stream, pagesize=(1100, 760) if plan else (612, 792), pageCompression=1)
    pages = list(range(1, 31 if plan else 680 if slot == "Manual" else 4))
    if revision:
        pages[22:25] = [25, 23, 24]
    for index, n in enumerate(pages):
        c.setStrokeColorRGB(0.12, 0.22, 0.32)
        c.setFillColorRGB(0.12, 0.22, 0.32)
        c.setFont("Helvetica-Bold", 16)
        if plan:
            label = f"E-{n - 19}" if n >= 20 else f"C-{n}"
            c.addPageLabel(index, prefix=label)
            c.rect(26, 26, 1048, 708)
            c.rect(34, 34, 1032, 692)
            c.drawString(
                56, 690, "01    /    POWER DISTRIBUTION     •     SINGLE LINE DIAGRAM"
            )
            c.setFont("Helvetica", 11)
            c.drawRightString(1044, 690, "SCHEMATIC ONLY    /    NOT FOR CONSTRUCTION")
            c.line(34, 669, 1066, 669)
            c.setLineWidth(2)
            c.line(135, 585, 960, 585)
            c.drawString(140, 594, "MCC-01     /     480 V    •    3 PH    •    60 Hz")
            c.line(540, 585, 540, 637)
            c.drawString(555, 630, "FROM MAIN SWITCHBOARD")
            for j, title in enumerate(
                ["PUMP 01", "PLC PANEL", "RADIO PANEL", "PUMP 02"]
            ):
                x = 186 + 240 * j + (38 if revision and j == 1 else 0)
                c.setLineWidth(1.2)
                c.line(x, 585, x, 535)
                c.circle(x, 531, 4)
                c.line(x, 527, x - 12, 505)
                c.circle(x, 501, 4)
                c.line(x, 497, x, 435)
                c.drawString(x + 12, 520, "CB-0" + str(j + 1))
                c.setDash(6, 4)
                c.rect(x - 86, 190, 172, 265)
                c.setDash()
                c.rect(x - 57, 371, 114, 64)
                c.line(x - 57, 371, x + 57, 435)
                c.drawString(x - 45, 414, "AC")
                c.drawString(x + 15, 384, "DC")
                c.line(x, 371, x, 283)
                if j in (1, 2):
                    c.line(x, 330, x + 52, 330)
                    c.line(x + 52, 330, x + 52, 315)
                    for k in range(4):
                        d = 15 if k % 2 == 0 else 8
                        c.line(x + 52 - d, 315 - k * 5, x + 52 + d, 315 - k * 5)
                    c.drawString(x - 70, 350, "UPS-0" + str(j))
                c.circle(x, 261, 22)
                c.drawCentredString(x, 257, "M" if j in (0, 3) else "24 V")
                c.setFont("Helvetica-Bold", 13)
                c.drawCentredString(x, 207, title)
                c.setFont("Helvetica", 11)
                c.drawCentredString(x, 165, f"FEEDER   0{j + 1}   /   {label}")
            c.line(34, 130, 1066, 130)
            c.line(34, 94, 1066, 94)
            c.drawString(
                54,
                107,
                "NOTES     1. COORDINATE WITH SECTION 13311.     2. VERIFY BACKUP POWER AT EACH CONTROL PANEL.",
            )
            for x in [323, 749, 897]:
                c.line(x, 34, x, 94)
            c.setFont("Helvetica-Bold", 17)
            c.drawString(52, 57, "NORTH BASIN   /   STATION 2")
            c.drawString(350, 57, "ELECTRICAL   •   POWER & CONTROLS")
            c.drawString(780, 57, f"90%   R{revision}")
            c.setFont("Helvetica-Bold", 30)
            c.drawString(940, 53, label)
        else:
            label = "13311-14" if n == 363 else str(n)
            c.addPageLabel(index, prefix=label)
            c.drawString(55, 721, "NORTH BASIN    /    " + slot.upper())
            c.line(55, 705, 557, 705)
            c.drawString(
                55,
                643,
                "SECTION 13311   •   CONTROL PANELS"
                if n == 363
                else f"Synthetic reference   /   {n}",
            )
            c.setFont("Helvetica", 12)
            c.drawString(
                55,
                584,
                "3.02.F    Provide independent UPS units for PLC and radio equipment."
                if n == 363
                else "Reserved for equipment schedules and installation requirements.",
            )
            c.drawString(
                55,
                546,
                "Check coordination with the corresponding electrical drawings.",
            )
            c.line(55, 75, 557, 75)
            c.drawRightString(557, 50, label)
        c.showPage()
    c.save()
    stream.seek(0)
    return stream
