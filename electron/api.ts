/** What the desktop shell offers the page as `window.dstv`. Types only, for both sides. */

export type ThemeSetting = "system" | "light" | "dark";

export interface Settings {
  theme: ThemeSetting;
  /** Minutes between checks for a new version; 0 is never. */
  updateInterval: number;
}

export interface UpdateState {
  /** Only the installed Windows app can update itself. */
  supported: boolean;
  /** "unpublished": there is no release yet; "unsupported": asked in a copy that cannot update. */
  phase: "idle" | "checking" | "current" | "downloading" | "ready" | "failed" | "unpublished" | "unsupported";
  /** The new version, while downloading and when ready. */
  version: string | null;
}

/** A part as read from disk; `key` is the identity of its path. */
export interface PartFile {
  key: string;
  path: string;
  name: string;
  text: string;
}

export interface RecentEntry {
  path: string;
  kind: "file" | "folder";
}

/** The outcome of opening: `failed` holds file names, `messages` whole sentences. */
export interface OpenedFiles {
  parts: PartFile[];
  failed: string[];
  messages: string[];
}

export interface AppInfo {
  version: string;
  electron: string;
  platform: string;
}

/** Stops a subscription. */
export type Unsubscribe = () => void;
type Subscribe<T> = (cb: (payload: T) => void) => Unsubscribe;

export interface DstvApi {
  ready(): void;
  openDialog(): Promise<void>;
  openFolderDialog(): Promise<void>;
  pathForFile(file: File): string;
  openDropped(paths: string[]): Promise<void>;
  getRecent(): Promise<RecentEntry[]>;
  openRecent(path: string): Promise<void>;
  clearRecent(): Promise<void>;
  onRecentChanged: Subscribe<RecentEntry[]>;
  getSettings(): Promise<Settings>;
  setTheme(theme: ThemeSetting): Promise<void>;
  setUpdateInterval(minutes: number): Promise<void>;
  getUpdateState(): Promise<UpdateState>;
  onUpdateChanged: Subscribe<UpdateState>;
  checkForUpdates(): Promise<void>;
  installUpdate(): Promise<void>;
  showReleaseNotes(): Promise<void>;
  savePng(dataUrl: string, suggestedName: string): Promise<string | null>;
  appInfo(): Promise<AppInfo>;
  onFilesOpened: Subscribe<OpenedFiles>;
  onMenuAction: Subscribe<string>;
}
