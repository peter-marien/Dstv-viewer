import { useEffect, useRef, useState } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { DstvApi, RecentEntry } from "../electron/api.ts";
import { shortcutsFor } from "./shortcuts.ts";

const baseName = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() || p;

const ICONS = {
  file: <><path d="M12 2.5H5v15h5M12 2.5L16 6.5V9M12 2.5V6.5H16" /><path d="M14.5 11.5v6M11.5 14.5h6" /></>,
  folder: <path d="M2.5 16V4.5h5l2 2h7V9M2.5 16l2.5-7h13l-2.5 7z" />,
  keyboard: <><rect x="1.5" y="5" width="17" height="10.5" rx="1.5" /><path d="M4.8 8.2h.01M8.3 8.2h.01M11.8 8.2h.01M15.2 8.2h.01M6.5 12.5h7" /></>,
  settings: <><circle cx="10" cy="10" r="2.6" /><path d="M8.6 2.5h2.8l.4 2.1 1.6.9 2-.7 1.4 2.4-1.6 1.4v1.8l1.6 1.4-1.4 2.4-2-.7-1.6.9-.4 2.1H8.6l-.4-2.1-1.6-.9-2 .7-1.4-2.4 1.6-1.4V8.6L3.2 7.2l1.4-2.4 2 .7 1.6-.9z" /></>,
  recent: <><circle cx="10" cy="10" r="7.3" /><path d="M10 5.5V10l3 2" /></>,
};

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: keyof typeof ICONS;
  label: string;
}

function IconButton({ icon, label, className = "", ...rest }: IconButtonProps) {
  return (
    <button className={`railbtn ${className}`} title={label} aria-label={label} {...rest}>
      <svg viewBox="0 0 20 20" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.4"
        strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{ICONS[icon]}</svg>
    </button>
  );
}

interface IconMenuProps {
  icon: keyof typeof ICONS;
  label: string;
  className?: string;
  children: (close: () => void) => ReactNode;
}

/** An icon with a menu beside it. `children` gets a function that closes the menu. */
function IconMenu({ icon, label, className = "", children }: IconMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      rootRef.current?.querySelector<HTMLElement>(".railbtn")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={`railmenu ${className}`} ref={rootRef}>
      <IconButton icon={icon} label={label} className={open ? "on" : ""}
        aria-expanded={open} onClick={() => setOpen((o) => !o)} />
      {open && (
        <>
          <div className="backdrop" onClick={() => setOpen(false)} />
          <div className="menu">{children(() => setOpen(false))}</div>
        </>
      )}
    </div>
  );
}

/** The recent files and folders. */
function RecentMenu({ shell }: { shell: DstvApi }) {
  const [recent, setRecent] = useState<RecentEntry[]>([]);

  useEffect(() => {
    shell.getRecent().then(setRecent);
    return shell.onRecentChanged(setRecent);
  }, [shell]);

  return (
    <IconMenu icon="recent" label="Recent files and folders">
      {(close) => (
        <>
          <h2>Recent</h2>
          {recent.length === 0 && <p className="note">Nothing opened yet.</p>}
          {recent.map((e) => (
            <button key={e.path} title={e.path} onClick={() => { close(); shell.openRecent(e.path); }}>
              {baseName(e.path)}{e.kind === "folder" ? "/" : ""}
              <span className="hpos">{e.path}</span>
            </button>
          ))}
          {recent.length > 0 && (
            <button className="clear" onClick={() => { close(); shell.clearRecent(); }}>Clear recent</button>
          )}
        </>
      )}
    </IconMenu>
  );
}

/** What every shortcut does. */
function ShortcutsMenu({ isDesktop }: { isDesktop: boolean }) {
  const groups = shortcutsFor({ isDesktop, isMac: /Mac/.test(navigator.userAgent) });
  return (
    <IconMenu icon="keyboard" label="Shortcuts" className="last">
      {() => groups.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          <dl className="shortcuts">
            {g.items.map(({ keys, does }) => (
              <div key={does}>
                <dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt>
                <dd>{does}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </IconMenu>
  );
}

interface IconBarProps {
  shell: DstvApi | undefined;
  onOpen: () => void;
  settingsOpen: boolean;
  onSettings: () => void;
}

/** The icons on the far left. Folders and recent parts need the desktop shell. */
export default function IconBar({ shell, onOpen, settingsOpen, onSettings }: IconBarProps) {
  return (
    <nav className="rail" aria-label="Tools">
      <IconButton icon="file" label="Open parts" className="primary" onClick={onOpen} />
      {shell && <IconButton icon="folder" label="Open folder" onClick={() => shell.openFolderDialog()} />}
      {shell && <RecentMenu shell={shell} />}
      <ShortcutsMenu isDesktop={Boolean(shell)} />
      <IconButton icon="settings" label="Settings" className={settingsOpen ? "on" : ""}
        aria-pressed={settingsOpen} onClick={onSettings} />
    </nav>
  );
}
