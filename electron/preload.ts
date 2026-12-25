import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { IpcRendererEvent } from "electron";
import type { DstvApi } from "./api.ts";

const subscribe = <T>(channel: string) => (cb: (payload: T) => void) => {
  const handler = (_e: IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => { ipcRenderer.removeListener(channel, handler); };
};

/**
 * Deliberately narrow surface: the renderer can ask for parts to be opened,
 * save a PNG, keep the settings and update the app, and nothing else. No fs, no path, no ipcRenderer leak. Every way of
 * opening parts answers through onFilesOpened.
 */
const api: DstvApi = {
  /** Tell the main process the subscriptions below are in place. */
  ready: () => ipcRenderer.send("renderer:ready"),

  /** Native open dialogs. */
  openDialog: () => ipcRenderer.invoke("dialog:open"),
  openFolderDialog: () => ipcRenderer.invoke("dialog:open-folder"),

  /** Path behind a dropped File object, for openDropped. */
  pathForFile: (file) => webUtils.getPathForFile(file),

  /** Open dropped files and folders. */
  openDropped: (paths) => ipcRenderer.invoke("paths:open", paths),

  /** The recent list, newest first: [{path, kind}]. */
  getRecent: () => ipcRenderer.invoke("recent:get"),
  openRecent: (path) => ipcRenderer.invoke("recent:open", path),
  clearRecent: () => ipcRenderer.invoke("recent:clear"),
  onRecentChanged: subscribe("recent:changed"),

  /** The settings, see api.ts. */
  getSettings: () => ipcRenderer.invoke("settings:get"),
  setTheme: (theme) => ipcRenderer.invoke("settings:set-theme", theme),

  setUpdateInterval: (minutes) => ipcRenderer.invoke("settings:set-update-interval", minutes),

  /** Updating the app. */
  getUpdateState: () => ipcRenderer.invoke("updates:get"),
  onUpdateChanged: subscribe("updates:changed"),
  checkForUpdates: () => ipcRenderer.invoke("updates:check"),
  installUpdate: () => ipcRenderer.invoke("updates:install"),
  showReleaseNotes: () => ipcRenderer.invoke("updates:notes"),

  /** Native save dialog for a PNG data URL. Resolves to the written path or null. */
  savePng: (dataUrl, suggestedName) =>
    ipcRenderer.invoke("file:save-png", { dataUrl, suggestedName }),

  appInfo: () => ipcRenderer.invoke("app:info"),

  /** Fired with {parts: [{key,path,name,text}], failed: [name], messages: [text]}. */
  onFilesOpened: subscribe("files:opened"),

  /** Fired for menu commands the renderer owns (tabs, views, files, export, settings). */
  onMenuAction: subscribe("menu:action"),
};

contextBridge.exposeInMainWorld("dstv", api);
