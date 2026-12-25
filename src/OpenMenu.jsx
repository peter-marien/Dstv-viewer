import React, { useEffect, useState } from "react";

const baseName = (p) => p.split(/[\\/]/).filter(Boolean).pop() || p;

/** Dropdown beside Open parts: open a folder, or something recent. Desktop only. */
export default function OpenMenu({ shell }) {
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    shell.getRecent().then(setRecent);
    return shell.onRecentChanged(setRecent);
  }, [shell]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const pick = (action) => () => { setOpen(false); action(); };

  return (
    <div className="openmenu">
      <button className="primary" aria-label="Open folder or recent" title="Open folder or recent"
        aria-expanded={open} onClick={() => setOpen((o) => !o)}>▾</button>
      {open && (
        <>
          <div className="backdrop" onClick={() => setOpen(false)} />
          <div className="menu">
            <button onClick={pick(shell.openFolderDialog)}>Open folder…</button>
            <h2>Recent</h2>
            {recent.length === 0 && <p className="note">Nothing opened yet.</p>}
            {recent.map((e) => (
              <button key={e.path} title={e.path} onClick={pick(() => shell.openRecent(e.path))}>
                {baseName(e.path)}{e.kind === "folder" ? "/" : ""}
                <span className="hpos">{e.path}</span>
              </button>
            ))}
            {recent.length > 0 && (
              <button className="clear" onClick={pick(shell.clearRecent)}>Clear recent</button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
