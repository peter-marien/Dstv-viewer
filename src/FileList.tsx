import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { OpenFile } from "./files.ts";

const FLAGS = {
  error: { mark: "✕", hint: "Not a DSTV file" },
  warning: { mark: "!", hint: "Opened with warnings" },
};

function flagOf(file: OpenFile) {
  if (!file.isDstv) return FLAGS.error;
  return file.model.warnings.length ? FLAGS.warning : null;
}

interface FileListProps {
  /** The files that match the filter. */
  files: OpenFile[];
  /** How many are open. */
  total: number;
  currentId: string;
  filter: string;
  onFilter: (text: string) => void;
  onShow: (id: string) => void;
  onStep: (by: number) => void;
  onClose: (id: string) => void;
  onCloseAll: () => void;
}

/** The open files, on the left of both tabs. */
export default function FileList({ files, total, currentId, filter, onFilter, onShow, onStep, onClose, onCloseAll }: FileListProps) {
  const [collapsed, setCollapsed] = useState(false);
  const rowsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    rowsRef.current?.querySelector(".filerow.on")?.scrollIntoView({ block: "nearest" });
  }, [currentId, collapsed]);

  if (collapsed) {
    return (
      <aside className="files collapsed">
        <button className="iconbtn" onClick={() => setCollapsed(false)}
          title="Show open parts" aria-label="Show open parts" aria-expanded="false">»</button>
        <span className="filecount">{total}</span>
      </aside>
    );
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    onStep(e.key === "ArrowDown" ? 1 : -1);
  };

  return (
    <aside className="files" aria-label="Open parts" onKeyDown={onKeyDown}>
      <div className="files-head">
        <h2>Parts</h2>
        <span className="filecount">{files.length === total ? total : `${files.length} / ${total}`}</span>
        <button className="linkbtn" onClick={onCloseAll}>Close all</button>
        <button className="iconbtn" onClick={() => setCollapsed(true)}
          title="Hide open parts" aria-label="Hide open parts" aria-expanded="true">«</button>
      </div>
      <input className="search" value={filter} onChange={(e) => onFilter(e.target.value)}
        placeholder="Filter parts…" aria-label="Filter parts" />
      <div className="filerows" ref={rowsRef} tabIndex={0} role="group" aria-label="Parts, use the up and down arrows">
        {files.length === 0 && <p className="note">No parts match “{filter}”.</p>}
        {files.map((f) => {
          const flag = flagOf(f);
          const { profile, length } = f.model.header;
          return (
            <div key={f.id} className={f.id === currentId ? "filerow on" : "filerow"} title={f.path || f.name}>
              <button className="fileopen" tabIndex={-1} aria-current={f.id === currentId ? "true" : undefined}
                onClick={() => onShow(f.id)}>
                <span className="ftitle">
                  {flag && (
                    <span className={flag === FLAGS.error ? "flag error" : "flag"} role="img"
                      title={flag.hint} aria-label={flag.hint}>{flag.mark}</span>
                  )}
                  {f.title}
                </span>
                <span className="hpos">{f.isDstv ? `${profile} · ${length.toFixed(0)} mm` : "Not a DSTV file"}</span>
              </button>
              <button className="iconbtn fileclose" tabIndex={-1} onClick={() => onClose(f.id)}
                title="Close" aria-label={`Close ${f.title}`}>×</button>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
