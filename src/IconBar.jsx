import React, { useEffect, useRef, useState } from "react";

const baseName = (p) => p.split(/[\\/]/).filter(Boolean).pop() || p;

const ICONS = {
  file: <><path d="M12 2.5H5v15h5M12 2.5L16 6.5V9M12 2.5V6.5H16" /><path d="M14.5 11.5v6M11.5 14.5h6" /></>,
  folder: <path d="M2.5 16V4.5h5l2 2h7V9M2.5 16l2.5-7h13l-2.5 7z" />,
  recent: <><circle cx="10" cy="10" r="7.3" /><path d="M10 5.5V10l3 2" /></>,
};

function IconButton({ icon, label, className = "", ...rest }) {
  return (
    <button className={`railbtn ${className}`} title={label} aria-label={label} {...rest}>
      <svg viewBox="0 0 20 20" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.4"
        strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{ICONS[icon]}</svg>
    </button>
  );
}

/** The recent files and folders, in a menu beside their icon. */
function RecentMenu({ shell }) {
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState([]);
  const rootRef = useRef(null);

  useEffect(() => {
    shell.getRecent().then(setRecent);
    return shell.onRecentChanged(setRecent);
  }, [shell]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      rootRef.current?.querySelector(".railbtn").focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const pick = (action) => () => { setOpen(false); action(); };

  return (
    <div className="recent" ref={rootRef}>
      <IconButton icon="recent" label="Recent files and folders" className={open ? "on" : ""}
        aria-expanded={open} onClick={() => setOpen((o) => !o)} />
      {open && (
        <>
          <div className="backdrop" onClick={() => setOpen(false)} />
          <div className="menu">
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

/** The icons on the far left. Folders and recent parts need the desktop shell. */
export default function IconBar({ shell, onOpen }) {
  return (
    <nav className="rail" aria-label="Open">
      <IconButton icon="file" label="Open parts" className="primary" onClick={onOpen} />
      {shell && <IconButton icon="folder" label="Open folder" onClick={() => shell.openFolderDialog()} />}
      {shell && <RecentMenu shell={shell} />}
    </nav>
  );
}
