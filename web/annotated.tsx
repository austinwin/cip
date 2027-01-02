import { PDFDocument, degrees } from "pdf-lib";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { InkShape, PinShape, type Stroke } from "./Ink";
import type { View, Workspace } from "./types";

async function bitmap(svg: React.ReactNode, width: number, height: number) {
  const el = document.createElement("div"),
    root = createRoot(el);
  flushSync(() => root.render(svg));
  const xml = new XMLSerializer().serializeToString(el.firstElementChild!);
  root.unmount();
  const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("Could not render markup"))),
        "image/png",
      ),
    );
    canvas.width = canvas.height = 0;
    return blob.arrayBuffer();
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function annotated(
  source: ArrayBuffer,
  w: Workspace,
  view: View,
  marks: Stroke[],
  one: boolean,
  pins: boolean,
  rotation?: (v: View) => number | undefined,
) {
  const original = await PDFDocument.load(source, { updateMetadata: false });
  const result = one ? await PDFDocument.create() : original;
  const pages = w.pages.filter(
    (p) => p.file_id === view.file_id && (!one || p.id === view.page_id),
  );
  if (!pages.length || (!one && original.getPageCount() !== pages.length))
    throw Error("PDF page index incomplete");
  const numbers = new Map(
    w.issues.filter((i) => i.status !== "draft").map((i) => [i.id, i.number]),
  );
  for (const page of pages) {
    const index = page.page_no - 1;
    const pdfPage = one
      ? result.addPage((await result.copyPages(original, [index]))[0])
      : result.getPage(index);
    const rotate = rotation?.({ ...view, page_id: page.id });
    if (rotate)
      pdfPage.setRotation(
        degrees((pdfPage.getRotation().angle + rotate) % 360),
      );
    const strokes = marks.filter((x) => x.page_id === page.id);
    const anchors = pins
      ? w.anchors.filter(
          (a) =>
            a.submission_id === view.submission_id &&
            a.page_id === page.id &&
            numbers.has(a.issue_id!),
        )
      : [];
    if (!strokes.length && !anchors.length) continue;
    const { x, y, width, height } = pdfPage.getCropBox();
    const scale = Math.min(4, 4096 / Math.max(width, height));
    const pw = Math.ceil(width * scale),
      ph = Math.ceil(height * scale);
    const bytes = await bitmap(
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={pw}
        height={ph}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
      >
        <g transform={`translate(${-x} ${y + height}) scale(1 -1)`}>
          {strokes.map((x) => (
            <InkShape key={x.id} mark={x.geometry} />
          ))}
          {anchors.map((a) => (
            <PinShape
              key={a.id}
              a={a}
              number={numbers.get(a.issue_id!)!}
              rotation={pdfPage.getRotation().angle}
            />
          ))}
        </g>
      </svg>,
      pw,
      ph,
    );
    pdfPage.drawImage(await result.embedPng(bytes), { x, y, width, height });
  }
  return new Blob(
    [new Uint8Array(await result.save({ updateFieldAppearances: false }))],
    { type: "application/pdf" },
  );
}
