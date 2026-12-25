import React, { useState, useEffect, useMemo, useReducer, useRef, useCallback } from "react";
import Viewport from "./Viewport.jsx";
import SourceTab from "./SourceTab.jsx";
import FileList from "./FileList.jsx";
import IconBar from "./IconBar.jsx";
import PanelSection from "./PanelSection.jsx";
import Settings from "./Settings.jsx";
import ItemList, { EyeButton } from "./ItemList.jsx";
import { FACE_NAMES } from "./dstv.js";
import { blockSource, headerItems, sourceGroups } from "./items.js";
import { sawAngles } from "./section.js";
import { DEFAULT_VIEW, VIEWS } from "./views.js";
import { currentFile, filesReducer, initialFiles, parsePart, visibleFiles } from "./files.js";
import { useTheme } from "./useTheme.js";

/** Present only when running inside the Electron shell. */
const shell = typeof window !== "undefined" ? window.dstv : undefined;
const isDesktop = Boolean(shell);

/** Sidebar sections that start open; the others start folded, to keep these in reach. */
const OPEN_SECTIONS = ["profile", "saw-angles", "BO", "SI"];

/** The header dimensions that mean something for this kind of profile. */
function profileDims(h) {
  switch (h.profileCode) {
    case "B": return [["Width", h.height], ["Thickness", h.webThk]];
    case "RU": return [["Diameter", h.height]];
    case "RO": return [["Diameter", h.height], ["Wall thk", h.webThk]];
    case "M": return [["Height", h.height], ["Width", h.width], ["Wall thk", h.webThk]];
    default: return [
      ["Height", h.height], ["Flange width", h.width],
      ["Flange thk", h.flangeThk], ["Web thk", h.webThk],
    ];
  }
}

/** "a.nc1, b.nc1 and 3 more" */
function nameList(names) {
  const shown = names.slice(0, 3).join(", ");
  return names.length > 3 ? `${shown} and ${names.length - 3} more` : shown;
}

function readBrowserFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: file.name, text: String(r.result) });
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

export default function App() {
  const [state, dispatch] = useReducer(filesReducer, undefined, initialFiles);
  /* "model", "source" or "settings" */
  const [tab, setTab] = useState("model");
  const partTab = useRef("model");
  const appearance = useTheme(shell);
  const [view, setView] = useState({ name: DEFAULT_VIEW, t: 0 });
  const [showLabels, setShowLabels] = useState(true);
  const [folded, setFolded] = useState({});
  const [holesHeight, setHolesHeight] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [toast, setToast] = useState(null);
  const apiRef = useRef(null);
  /* kept here so the model looks the same after the Source tab or the settings */
  const orbitRef = useRef(null);
  const fileRef = useRef(null);
  const toastTimer = useRef(0);

  const file = currentFile(state);
  const { model, selected, hidden, isDstv, name: filename, path: filepath } = file;
  const setSelected = useCallback((hole) => dispatch({ type: "select-hole", hole }), []);

  const hideItems = useCallback((lines, hide) => dispatch({ type: "hide-items", lines, hide }), []);

  const flash = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), Math.max(3200, msg.length * 60));
  }, []);

  /* --- settings, shown in place of the part --- */
  useEffect(() => { if (tab !== "settings") partTab.current = tab; }, [tab]);
  const closeSettings = useCallback(() => setTab((t) => (t === "settings" ? partTab.current : t)), []);
  const toggleSettings = () => (tab === "settings" ? closeSettings() : setTab("settings"));
  // opening, closing or stepping to a part shows it
  useEffect(closeSettings, [closeSettings, state.files, state.currentId]);

  /** Every way of opening ends here; what went wrong is summed up in one message. */
  const applyOpened = useCallback(({ parts, failed, messages }) => {
    dispatch({ type: "add", parts: parts.map(parsePart) });
    const lines = [...messages];
    if (failed.length) lines.push(`Could not read ${nameList(failed)}.`);
    if (lines.length) flash(lines.join(" "));
  }, [flash]);

  /* --- opening files --- */
  const openFile = useCallback(async () => {
    if (isDesktop) {
      try {
        await shell.openDialog();
      } catch (err) {
        flash(`Could not open the files: ${err.message}`);
      }
    } else {
      fileRef.current?.click();
    }
  }, [flash]);

  const openBrowserFiles = useCallback(async (list) => {
    const picked = [...list];
    const reads = await Promise.allSettled(picked.map(readBrowserFile));
    applyOpened({
      parts: reads.filter((r) => r.status === "fulfilled").map((r) => r.value),
      failed: picked.filter((_f, i) => reads[i].status === "rejected").map((f) => f.name),
      messages: [],
    });
  }, [applyOpened]);

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = [...e.dataTransfer.files];
    if (!dropped.length) return;
    if (isDesktop) shell.openDropped(dropped.map((f) => shell.pathForFile(f)));
    else openBrowserFiles(dropped);
  }, [openBrowserFiles]);

  /* --- exporting --- */
  const exportPng = useCallback(async () => {
    const api = apiRef.current;
    if (!api) return;
    if (tab !== "model") {
      setTab("model");
      flash("Switch to the Model tab finished - press export again.");
      return;
    }
    if (!isDstv) {
      flash("This is not a DSTV file, so there is no view to export.");
      return;
    }
    const dataUrl = api.snapshot();
    const suggested = filename.replace(/\.[^.]+$/, "") + ".png";
    if (isDesktop) {
      const written = await shell.savePng(dataUrl, suggested);
      if (written) flash(`Saved ${written}`);
    } else {
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = suggested;
      a.click();
    }
  }, [filename, isDstv, tab, flash]);

  /* --- native shell wiring --- */
  useEffect(() => {
    if (!isDesktop) return;
    const offMenu = shell.onMenuAction((action) => {
      if (action === "export-png") exportPng();
      else if (action === "tab-model") setTab("model");
      else if (action === "tab-source") setTab("source");
      else if (action === "settings") setTab("settings");
      else if (action === "next-file") dispatch({ type: "step", by: 1, wrap: true });
      else if (action === "previous-file") dispatch({ type: "step", by: -1, wrap: true });
      else if (action === "close-file") dispatch({ type: "close" });
      else if (action === "close-all") dispatch({ type: "close-all" });
      else if (action.startsWith("view-")) {
        setTab("model");
        setView({ name: action.slice(5), t: Date.now() });
      }
    });
    return offMenu;
  }, [exportPng]);

  useEffect(() => {
    if (!isDesktop) return undefined;
    const off = shell.onFilesOpened(applyOpened);
    shell.ready();
    return off;
  }, [applyOpened]);

  /* --- derived summary --- */
  const roundCount = model.holes.filter((h) => !h.slotted).length;
  const slotCount = model.holes.filter((h) => h.slotted).length;
  const { web: webCuts, flange: flangeCuts } = useMemo(() => sawAngles(model), [model]);
  const cutsFromHeader = Boolean(webCuts.fromHeader || flangeCuts.fromHeader);
  const fmtCut = (c) => (c.angle < 0.05 ? "square" : `${c.angle.toFixed(1)}°`);
  /* kept here so a folded section stays folded across tabs and parts */
  const fold = (id) => {
    const collapsed = folded[id] ?? !OPEN_SECTIONS.includes(id);
    return { collapsed, onToggle: () => setFolded((f) => ({ ...f, [id]: !collapsed })) };
  };
  const header = useMemo(() => headerItems(model), [model]);
  const headerSource = useMemo(() => blockSource(model, ["ST"]), [model]);
  const sawSource = useMemo(() => blockSource(model, [
    ...(webCuts.fromHeader && flangeCuts.fromHeader ? [] : ["AK"]),
    ...(cutsFromHeader ? ["ST"] : []),
  ]), [model, webCuts, flangeCuts, cutsFromHeader]);
  const groups = useMemo(() => sourceGroups(model), [model]);
  /* hides the whole group, or shows it again once nothing of it is visible */
  const hideAll = (g) => {
    const lines = g.items.filter((it) => it.drawn).map((it) => it.line);
    if (!lines.length) return <span className="notdrawn" title="The model does not show these">not drawn</span>;
    const allHidden = lines.every((l) => hidden.has(l));
    return <EyeButton hidden={allHidden} what={`all ${g.title.toLowerCase()}`} onClick={() => hideItems(lines, !allHidden)} />;
  };
  const sel = model.holes.find((h) => h.id === selected) || null;

  return (
    <div
      className="app"
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      <header className="top">
        <div className="brand">
          <span className="mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="26" height="26">
              <path d="M3 6h26v4H20v12h9v4H3v-4h9V10H3z" style={{ fill: "var(--mill)" }} />
            </svg>
          </span>
          <div className="brandtext">
            <h1>DSTV Part Viewer</h1>
            <p title={filepath || filename}>
              {isDstv
                ? `${model.header.profile} · ${model.header.grade} · piece ${model.header.piece}`
                : filename}
            </p>
          </div>
        </div>

        <nav className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "model"} className={tab === "model" ? "on" : ""} onClick={() => setTab("model")}>Model</button>
          <button role="tab" aria-selected={tab === "source"} className={tab === "source" ? "on" : ""} onClick={() => setTab("source")}>Source</button>
        </nav>

        <div className="actions">
          <button className="ghost" onClick={() => { closeSettings(); dispatch({ type: "add-sample" }); }}>Sample</button>
          <button className="ghost" onClick={exportPng}>Export PNG</button>
          {!isDesktop && (
            <input ref={fileRef} type="file" accept=".nc,.nc1,.dstv,.txt" multiple hidden
              onChange={(e) => { openBrowserFiles(e.target.files); e.target.value = ""; }} />
          )}
        </div>
      </header>

      {isDstv && model.warnings.length > 0 && (
        <div className="warn">{model.warnings.map((w, i) => <span key={i}>{w}</span>)}</div>
      )}

      <div className="work">
        <IconBar shell={shell} onOpen={openFile}
          settingsOpen={tab === "settings"} onSettings={toggleSettings} />

        {tab !== "settings" && state.files.length > 1 && (
          <FileList files={visibleFiles(state)} total={state.files.length}
            currentId={state.currentId} filter={state.filter}
            onFilter={(text) => dispatch({ type: "filter", text })}
            onShow={(id) => dispatch({ type: "show", id })}
            onStep={(by) => dispatch({ type: "step", by })}
            onClose={(id) => dispatch({ type: "close", id })}
            onCloseAll={() => dispatch({ type: "close-all" })} />
        )}

        <main className={tab === "model" ? "body split" : "body"}>
          {tab === "settings" ? (
            <Settings theme={appearance.setting} onTheme={appearance.change} onClose={closeSettings} />
          ) : tab === "model" ? (
            <>
              {isDstv && <aside className="panel">
                <PanelSection title="Profile" source={headerSource} {...fold("profile")}>
                  <dl className="specs">
                    <div><dt>Section</dt><dd>{model.header.profile}</dd></div>
                    <div><dt>Length</dt><dd>{model.header.length.toFixed(1)} mm</dd></div>
                    {profileDims(model.header).map(([label, value]) => (
                      <div key={label}><dt>{label}</dt><dd>{value.toFixed(1)} mm</dd></div>
                    ))}
                  </dl>
                </PanelSection>

                <PanelSection title="Header" source={headerSource} {...fold("header")}
                  extra={<span className="counts">{header.length}</span>}>
                  <dl className="specs">
                    {header.map(({ line, label, value }) => (
                      <div key={`${line}-${label}`} title={`line ${line + 1}`}><dt>{label}</dt><dd>{value}</dd></div>
                    ))}
                  </dl>
                </PanelSection>

                <PanelSection title="Saw angles" source={sawSource} {...fold("saw-angles")}>
                  <div className="cutrow"><span>Web start</span><b>{fmtCut(webCuts.start)}</b></div>
                  <div className="cutrow"><span>Web end</span><b>{fmtCut(webCuts.end)}</b></div>
                  <div className="cutrow"><span>Flange start</span><b>{fmtCut(flangeCuts.start)}</b></div>
                  <div className="cutrow"><span>Flange end</span><b>{fmtCut(flangeCuts.end)}</b></div>
                  <p className="note">
                    {cutsFromHeader
                      ? "Taken from the ST header - the file has no outer contour (AK) for these faces."
                      : "Measured off the outer contours (AK), not the ST header value."}
                  </p>
                </PanelSection>

                {groups.map((g) => (
                  <PanelSection key={g.id} title={g.title} source={g.source} grow={g.id === "BO"}
                    height={holesHeight} onResize={setHolesHeight} {...fold(g.id)}
                    extra={g.id === "BO" ? (
                      <span className="counts">
                        <i style={{ background: "var(--punch)" }} />{roundCount}
                        <i style={{ background: "var(--mill)" }} />{slotCount}
                      </span>
                    ) : <span className="counts">{g.items.length}</span>}
                    action={hideAll(g)}>
                    <div className="itemlist">
                      <ItemList group={g} hidden={hidden} onHide={hideItems}
                        selected={selected} onSelect={setSelected} />
                    </div>
                  </PanelSection>
                ))}
              </aside>}

              <div className="stage">
                <Viewport model={isDstv ? model : null} selected={selected} hidden={hidden} onSelect={setSelected}
                  view={view} showLabels={showLabels} theme={appearance.theme} orbitRef={orbitRef}
                  onApi={(api) => { apiRef.current = api; }} />

                <div className="overlay-tl">
                  {VIEWS.map((v) => (
                    <button key={v.name} className={view.name === v.name ? "vbtn on" : "vbtn"}
                      onClick={() => setView({ name: v.name, t: Date.now() })}>{v.label}</button>
                  ))}
                  <button className={showLabels ? "vbtn notes on" : "vbtn notes"} onClick={() => setShowLabels((s) => !s)}>notes</button>
                </div>

                {!isDstv && (
                  <div className="notdstv" role="alert">
                    <b>Not a DSTV file</b>
                    <span>{filename} has no ST header block. The Source tab shows its content.</span>
                  </div>
                )}

                {isDstv && sel && (
                  <div className="overlay-br">
                    <b style={{ color: sel.slotted ? "var(--mill)" : "var(--punch)" }}>{sel.rectangular ? "Rectangular hole" : sel.slotted ? "Slotted hole" : "Round hole"}</b>
                    <span>{FACE_NAMES[sel.face] || sel.face}</span>
                    <span>x {sel.x.toFixed(1)} · y {sel.y.toFixed(1)}</span>
                    <span>⌀ {sel.diameter.toFixed(1)}{sel.slotted ? ` · ${sel.totalLength.toFixed(1)} × ${sel.totalWidth.toFixed(1)} · ${sel.slotAngle}°` : ""}</span>
                    <span className="muted">line {sel.line + 1}</span>
                  </div>
                )}

                <div className="overlay-bl muted">Drag to orbit · shift-drag to pan · scroll to zoom · click a hole</div>
              </div>
            </>
          ) : (
            <SourceTab key={file.id} model={model} filename={filepath || filename}
              selected={selected} onSelect={setSelected} />
          )}
        </main>
      </div>

      <footer className="status">
        <span>{filepath || filename}</span>
        <span className="muted">
          {model.blocks.length} blocks · {model.holes.length} holes ({roundCount} round, {slotCount} slotted)
        </span>
      </footer>

      {dragOver && <div className="dropzone">{isDesktop ? "Drop DSTV files or a folder to open them" : "Drop DSTV files to open them"}</div>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
