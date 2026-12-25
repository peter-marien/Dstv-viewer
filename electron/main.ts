import { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, powerMonitor, shell } from "electron";
import type { MenuItemConstructorOptions } from "electron";
import electronUpdater from "electron-updater";
import path from "node:path";
import fs from "node:fs/promises";
import type { AppInfo, OpenedFiles } from "./api.ts";
import { collectParts, pathsFromArgv } from "./parts.ts";
import { createRecent } from "./recent.ts";
import { createSettings, WINDOW_COLORS } from "./settings.ts";
import { createUpdates } from "./updates.ts";

const RELEASES = "https://github.com/peter-marien/Dstv-viewer/releases";

/** Set by vite-plugin-electron under `npm run dev`. */
const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const isDev = !app.isPackaged && Boolean(DEV_URL);
const FILTERS = [
  { name: "DSTV part files", extensions: ["nc1", "nc", "dstv"] },
  { name: "All files", extensions: ["*"] },
];

let win: BrowserWindow | null = null;
/** True once the renderer is listening for files:opened. */
let rendererReady = false;
/** Paths from argv, file associations or a second launch, waiting to be opened. */
let queued: string[] = [];
let queueTimer: NodeJS.Timeout | undefined;
let recent: ReturnType<typeof createRecent>;
let settings: ReturnType<typeof createSettings>;
let updates: ReturnType<typeof createUpdates>;

/** Folders with more parts than this ask before opening. */
const FOLDER_CONFIRM_ABOVE = 10;
/** Explorer starts one process per selected file; wait this long to group them. */
const QUEUE_DELAY_MS = 250;
/** How long after loading the window is shown when its first paint was not reported. */
const SHOW_FALLBACK_MS = 500;

/* ------------------------------------------------------------------ */
/*  Opening parts                                                      */
/* ------------------------------------------------------------------ */

async function confirmFolder(folder: string, count: number) {
  if (count <= FOLDER_CONFIRM_ABOVE) return true;
  const { response } = await dialog.showMessageBox(win!, {
    type: "question",
    title: "Open folder",
    message: `This folder has ${count} parts. Open them all?`,
    detail: folder,
    buttons: ["Open all", "Cancel"],
    defaultId: 0,
    cancelId: 1,
  });
  return response === 0;
}

/** Read files and folders and push them into the renderer in one go. */
async function openPaths(paths: string[]) {
  if (!paths.length) return;
  const { parts, failed, emptyFolders, opened } = await collectParts(paths, confirmFolder);

  const messages = emptyFolders.map((f) => `No .nc1, .nc or .dstv files in ${path.basename(f) || f}.`);
  const unreadable: string[] = [];
  for (const f of failed) {
    if (f.missing && recent.has(f.path)) {
      recent.remove(f.path);
      messages.push(`${f.name} no longer exists and was removed from the recent list.`);
    } else {
      unreadable.push(f.name);
    }
  }

  recent.add(opened);
  // the operating system's own list (jump list, dock) only takes files
  opened.filter((e) => e.kind === "file").forEach((e) => app.addRecentDocument(e.path));

  if (parts.length || unreadable.length || messages.length) {
    const result: OpenedFiles = { parts, failed: unreadable, messages };
    win?.webContents.send("files:opened", result);
  }
}

/** Open paths that arrive from outside the window, once it can show them. */
function queuePaths(paths: string[]) {
  if (!paths.length) return;
  queued.push(...paths);
  if (!win && app.isReady()) createWindow();
  clearTimeout(queueTimer);
  queueTimer = setTimeout(flushQueue, QUEUE_DELAY_MS);
}

function flushQueue() {
  if (!rendererReady) return;
  const paths = queued;
  queued = [];
  openPaths(paths);
}

async function openViaDialog() {
  const res = await dialog.showOpenDialog(win!, {
    title: "Open DSTV parts",
    properties: ["openFile", "multiSelections"],
    filters: FILTERS,
  });
  if (!res.canceled) await openPaths(res.filePaths);
}

async function openFolderViaDialog() {
  const res = await dialog.showOpenDialog(win!, {
    title: "Open folder of DSTV parts",
    properties: ["openDirectory"],
  });
  if (!res.canceled) await openPaths(res.filePaths);
}

function clearRecent() {
  recent.clear();
  app.clearRecentDocuments();
}

function recentChanged() {
  buildMenu();
  win?.webContents.send("recent:changed", recent.list());
}

/* ------------------------------------------------------------------ */
/*  Menu                                                               */
/* ------------------------------------------------------------------ */

function buildMenu() {
  const isMac = process.platform === "darwin";
  const send = (action: string) => () => win?.webContents.send("menu:action", action);
  const recentItems = recent.list().map((e) => ({
    // a single & would be read as a keyboard mnemonic
    label: (e.kind === "folder" ? `${e.path}${path.sep}` : e.path).replace(/&/g, "&&"),
    click: () => openPaths([e.path]),
  }));

  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: "appMenu" as const }] : []),
    {
      label: "File",
      submenu: [
        { label: "Open parts…", accelerator: "CmdOrCtrl+O", click: openViaDialog },
        { label: "Open folder…", accelerator: "CmdOrCtrl+Shift+O", click: openFolderViaDialog },
        {
          label: "Open Recent",
          submenu: [
            ...(recentItems.length ? recentItems : [{ label: "No recent parts", enabled: false }]),
            { type: "separator" },
            { label: "Clear recent", enabled: recentItems.length > 0, click: clearRecent },
          ],
        },
        { type: "separator" },
        { label: "Close part", accelerator: "CmdOrCtrl+W", click: send("close-file") },
        { label: "Close all parts", accelerator: "CmdOrCtrl+Shift+W", click: send("close-all") },
        { type: "separator" },
        {
          label: "Export view as PNG…",
          accelerator: "CmdOrCtrl+E",
          click: send("export-png"),
        },
        { type: "separator" },
        { label: "Settings…", accelerator: "CmdOrCtrl+,", click: send("settings") },
        { type: "separator" },
        isMac ? { role: "close", accelerator: "Cmd+Alt+W" } : { role: "quit" },
      ],
    },
    {
      label: "View",
      submenu: [
        { label: "Model tab", accelerator: "CmdOrCtrl+1", click: send("tab-model") },
        { label: "Source tab", accelerator: "CmdOrCtrl+2", click: send("tab-source") },
        { type: "separator" },
        { label: "Next part", accelerator: "Ctrl+Tab", click: send("next-file") },
        { label: "Previous part", accelerator: "Ctrl+Shift+Tab", click: send("previous-file") },
        { type: "separator" },
        { label: "Front left", accelerator: "CmdOrCtrl+I", click: send("view-front-left") },
        { label: "Front right", click: send("view-front-right") },
        { label: "Back left", click: send("view-back-left") },
        { label: "Back right", click: send("view-back-right") },
        { label: "Front", accelerator: "CmdOrCtrl+F", click: send("view-front") },
        { label: "Back", click: send("view-back") },
        { label: "Left", click: send("view-left") },
        { label: "Right", accelerator: "CmdOrCtrl+R", click: send("view-right") },
        { label: "Top", accelerator: "CmdOrCtrl+T", click: send("view-top") },
        { label: "Bottom", click: send("view-bottom") },
        { type: "separator" },
        { role: "togglefullscreen" },
        { role: "toggleDevTools" },
        // reloading closes every part; its stock Ctrl+R would also hide the right view
        ...(isDev ? [{ role: "reload" as const, accelerator: "F5" }] : []),
      ],
    },
    // the stock window menu would claim Ctrl+W for closing the window
    isMac ? { role: "windowMenu" } : { label: "Window", submenu: [{ role: "minimize" }] },
    {
      role: "help",
      submenu: [
        {
          label: "About DSTV Viewer",
          click: () =>
            dialog.showMessageBox(win!, {
              type: "info",
              title: "About DSTV Viewer",
              message: `DSTV Viewer ${app.getVersion()}`,
              detail:
                "Visualises DSTV / NC1 part files: round holes and slotted holes " +
                "from BO blocks, and saw angles derived from the AK outer contour.\n\n" +
                `Electron ${process.versions.electron} · Chromium ${process.versions.chrome}`,
            }),
        },
        {
          label: "DSTV format reference",
          click: () => shell.openExternal("https://www.steel-sdc.com/"),
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ------------------------------------------------------------------ */
/*  Window                                                             */
/* ------------------------------------------------------------------ */

/** The colours around the page: before it is drawn, and behind the window buttons. */
function windowColors() {
  const c = WINDOW_COLORS[nativeTheme.shouldUseDarkColors ? "dark" : "light"];
  return {
    backgroundColor: c.background,
    titleBarOverlay: { color: c.titleBar, symbolColor: c.symbols, height: 36 },
  };
}

/** The theme changed, by the setting or by the system. */
function applyWindowColors() {
  if (!win) return;
  const { backgroundColor, titleBarOverlay } = windowColors();
  win.setBackgroundColor(backgroundColor);
  // macOS draws its own window buttons
  if (process.platform !== "darwin") win.setTitleBarOverlay(titleBarOverlay);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    // The app draws its own header; the system only adds the window buttons.
    titleBarStyle: "hidden",
    ...windowColors(),
    // the built app has its icon inside; run from the source, the window would show the one of Electron
    ...(app.isPackaged ? {} : { icon: path.join(import.meta.dirname, "..", "build", "icon.ico") }),
    webPreferences: {
      preload: path.join(import.meta.dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // ready-to-show is the first paint, but it does not always come for a hidden window;
  // without the fallback the app would then run without ever being seen
  const created = win;
  const show = () => { if (!created.isDestroyed() && !created.isVisible()) created.show(); };
  created.once("ready-to-show", show);
  created.webContents.once("did-finish-load", () => setTimeout(show, SHOW_FALLBACK_MS));

  // a reload drops the subscriptions until the renderer reports in again
  win.webContents.on("did-start-loading", () => { rendererReady = false; });

  // Keep navigation inside the app; send real links to the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  if (isDev && DEV_URL) {
    win.loadURL(DEV_URL);
  } else {
    win.loadFile(path.join(import.meta.dirname, "..", "dist", "index.html"));
  }

  win.on("closed", () => { win = null; rendererReady = false; });
}

/* ------------------------------------------------------------------ */
/*  IPC                                                                */
/* ------------------------------------------------------------------ */

ipcMain.on("renderer:ready", () => {
  rendererReady = true;
  flushQueue();
});

ipcMain.handle("dialog:open", openViaDialog);
ipcMain.handle("dialog:open-folder", openFolderViaDialog);
ipcMain.handle("paths:open", (_e, paths: string[]) => openPaths(paths.filter(Boolean)));

ipcMain.handle("recent:get", () => recent.list());
ipcMain.handle("recent:open", (_e, p: string) => { if (recent.has(p)) return openPaths([p]); });
ipcMain.handle("recent:clear", clearRecent);

ipcMain.handle("settings:get", () => settings.get());
ipcMain.handle("settings:set-theme", (_e, theme) => {
  // the page follows through prefers-color-scheme, the window through "updated"
  if (settings.setTheme(theme)) nativeTheme.themeSource = theme;
});

ipcMain.handle("settings:set-update-interval", (_e, minutes: number) => {
  if (settings.setUpdateInterval(minutes)) updates.schedule(minutes);
});

ipcMain.handle("updates:get", () => updates.get());
ipcMain.handle("updates:check", () => updates.check());
ipcMain.handle("updates:install", () => updates.install());
ipcMain.handle("updates:notes", () => {
  const { version } = updates.get();
  return shell.openExternal(version ? `${RELEASES}/tag/v${version}` : RELEASES);
});

ipcMain.handle("file:save-png", async (_e, { dataUrl, suggestedName }: { dataUrl: string; suggestedName: string }) => {
  const res = await dialog.showSaveDialog(win!, {
    title: "Export view as PNG",
    defaultPath: suggestedName || "dstv-view.png",
    filters: [{ name: "PNG image", extensions: ["png"] }],
  });
  if (res.canceled || !res.filePath) return null;
  const base64 = String(dataUrl).replace(/^data:image\/png;base64,/, "");
  await fs.writeFile(res.filePath, Buffer.from(base64, "base64"));
  return res.filePath;
});

ipcMain.handle("app:info", (): AppInfo => ({
  version: app.getVersion(),
  electron: process.versions.electron,
  platform: process.platform,
}));

/* ------------------------------------------------------------------ */
/*  Lifecycle — single instance, file associations, argv              */
/* ------------------------------------------------------------------ */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_e, argv, cwd) => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
    queuePaths(pathsFromArgv(argv, cwd));
  });

  // macOS: double-click / "Open with" arrives here, possibly before ready.
  app.on("open-file", (event, filePath) => {
    event.preventDefault();
    queuePaths([filePath]);
  });

  app.whenReady().then(() => {
    recent = createRecent(path.join(app.getPath("userData"), "recent.json"), recentChanged);
    settings = createSettings(path.join(app.getPath("userData"), "settings.json"));
    nativeTheme.themeSource = settings.get().theme;
    nativeTheme.on("updated", applyWindowColors);
    // only the Windows installer can be replaced by a newer one
    const canUpdate = app.isPackaged && process.platform === "win32";
    updates = createUpdates(canUpdate ? electronUpdater.autoUpdater : null,
      (state) => win?.webContents.send("updates:changed", state));
    updates.schedule(settings.get().updateInterval);
    updates.start();
    powerMonitor.on("resume", updates.wake);
    app.once("before-quit", updates.stop);

    buildMenu();
    createWindow();
    queuePaths(pathsFromArgv(process.argv, process.cwd()));

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
