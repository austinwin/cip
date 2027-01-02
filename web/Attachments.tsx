import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Paperclip,
  X,
} from "lucide-react";
import { getDocument, type PDFDocumentProxy } from "pdfjs-dist";
import "./comments.css";

const size = (n: number) =>
  n < 1048576 ? Math.ceil(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";
export function Attach({
  files,
  change,
  disabled,
}: {
  files: File[];
  change: (f: File[]) => void;
  disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, fail] = useState("");
  function queue(list: File[]) {
    if (
      list.length > 5 ||
      list.reduce((n, f) => n + f.size, 0) > 20 * 1048576 ||
      list.some((f) => !f.size || f.size > 10 * 1048576)
    ) {
      fail("Choose up to 5 nonempty files, 10 MB each and 20 MB total.");
      return;
    }
    fail("");
    change(list);
  }
  return (
    <div className="attachmentPicker">
      <input
        ref={input}
        type="file"
        aria-label="Attachments"
        hidden
        multiple
        disabled={disabled}
        accept=".pdf,.jpg,.jpeg,.png,.txt,.csv,.xlsx"
        onChange={(e) => {
          queue([...files, ...Array.from(e.target.files || [])]);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        title="PDF, JPEG, PNG, XLSX, TXT or CSV · Up to 5 files, 10 MB each, 20 MB total"
      >
        <Paperclip size={14} />
        Attach files
      </button>
      {files.map((f, i) => (
        <div className="evidenceFile" key={i}>
          <span title={f.name}>{f.name}</span>
          <small>{size(f.size)}</small>
          <button
            type="button"
            disabled={disabled}
            title={"Remove " + f.name}
            onClick={() => queue(files.filter((_, n) => n !== i))}
          >
            <X size={14} />
          </button>
        </div>
      ))}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}

function PDF({ url }: { url: string }) {
  const [doc, set] = useState<PDFDocumentProxy>(),
    [page, go] = useState(1),
    [error, fail] = useState(false);
  const target = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const task = getDocument({ url, enableXfa: false });
    let live = true;
    task.promise
      .then((d) => {
        if (live) set(d);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
      void task.destroy();
    };
  }, [url]);
  useEffect(() => {
    if (!doc) return;
    let live = true,
      cancel = () => {};
    doc
      .getPage(page)
      .then((p) => {
        if (!live) return;
        const canvas = target.current!,
          rect = p.getViewport({ scale: 1 });
        const viewport = p.getViewport({
          scale: Math.min(2200 / rect.width, 3000 / rect.height),
        });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const render = p.render({ canvas, viewport });
        cancel = () => render.cancel();
        return render.promise;
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
      cancel();
    };
  }, [doc, page]);
  if (error)
    return (
      <p role="alert">
        Unable to preview this PDF. Download it to open locally.
      </p>
    );
  return doc ? (
    <>
      <div className="previewPages">
        <button
          title="Previous attachment page"
          disabled={page <= 1}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft size={16} />
        </button>
        {page} / {doc.numPages}
        <button
          title="Next attachment page"
          disabled={page >= doc.numPages}
          onClick={() => go(page + 1)}
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <canvas key={page} ref={target} />
    </>
  ) : (
    <p>Loading PDF…</p>
  );
}

function Content({ file, url }) {
  const [body, set] = useState<any>(),
    [index, choose] = useState(0),
    [error, fail] = useState(false);
  const book = file.name.toLowerCase().endsWith(".xlsx");
  const image = file.type.startsWith("image/"),
    pdf = file.type === "application/pdf";
  useEffect(() => {
    if (image || pdf) return;
    const controller = new AbortController();
    fetch(url + (book ? "?preview=true" : ""), { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return book ? await r.json() : (await r.text()).slice(0, 100000);
      })
      .then(set)
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [url, book, image, pdf]);
  if (error)
    return (
      <p role="alert">
        Preview unavailable. Check your access or download the file.
      </p>
    );
  if (pdf) return <PDF url={url} />;
  if (image)
    return <img src={url} alt={file.name} onError={() => fail(true)} />;
  if (body === undefined) return <p>Opening file…</p>;
  if (!book)
    return (
      <pre>
        {body}
        {body.length === 100000 ? "\n… Download for the complete text." : ""}
      </pre>
    );
  return (
    <>
      <div className="previewPages">
        <select
          aria-label="Preview worksheet"
          value={index}
          onChange={(e) => choose(Number(e.target.value))}
        >
          {body.sheets.map((s, i) => (
            <option key={i} value={i}>
              {s.title}
            </option>
          ))}
        </select>
        <small>
          First 10 sheets · 60 rows × 20 columns · Values only, up to 160
          characters
        </small>
      </div>
      <table>
        <tbody>
          {body.sheets[index].cells.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Preview({ file, url, close }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="filePreview"
      aria-label="Attachment preview"
      onClose={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="evidenceFile">
        <Paperclip size={16} />
        <span title={file.name}>{file.name}</span>
        <small>{size(file.bytes)}</small>
        <a href={url} download={file.name} title="Download attachment">
          <Download size={17} />
        </a>
        <button
          type="button"
          title="Close preview"
          onClick={() => ref.current?.close()}
        >
          <X size={17} />
        </button>
      </div>
      <div className="previewBody">
        <Content file={file} url={url} />
      </div>
    </dialog>
  );
}
export function Evidence({ event }) {
  const [active, show] = useState<any>();
  const path = "/api/p/" + event.project_id + "/attachments/";
  if (!event.attachments?.length) return null;
  return (
    <div className="evidence">
      {event.attachments.map((f) => (
        <button
          className="evidenceFile"
          key={f.id}
          type="button"
          title={"Preview " + f.name}
          onClick={() => show(f)}
        >
          <Paperclip size={14} />
          <span>{f.name}</span>
          <small>{size(f.bytes)}</small>
        </button>
      ))}
      {active && (
        <Preview
          file={active}
          url={path + active.id}
          close={() => show(undefined)}
        />
      )}
    </div>
  );
}
