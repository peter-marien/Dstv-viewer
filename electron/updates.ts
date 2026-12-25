/** When to look for a new version, and how far that is. No Electron in here. */

import type { UpdateState } from "./api.ts";

/** The part of electron-updater's autoUpdater that is used; it downloads what it finds. */
export interface Updater {
  checkForUpdates(): Promise<{
    isUpdateAvailable: boolean;
    updateInfo: { version: string };
    downloadPromise?: Promise<unknown> | null;
  } | null>;
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void;
}

const MINUTE = 60_000;
/** Wait before trying again after a failed check, doubled every time. */
const RETRY_MS = 30_000;
const MAX_RETRIES = 3;
/** What electron-updater says of a repository without releases; its error codes for that differ. */
const NO_RELEASES = "No published versions on GitHub";
/** The network needs a moment after the computer wakes. */
const WAKE_MS = 15_000;

/** Without an updater nothing is ever checked. */
export function createUpdates(updater: Updater | null, onChange: (state: UpdateState) => void) {
  let state: UpdateState = { supported: updater != null, phase: "idle", version: null };
  let minutes = 0;
  let interval: NodeJS.Timeout | undefined;
  let retry: NodeJS.Timeout | undefined;
  let retries = 0;
  let running: Promise<boolean> | null = null;

  const set = (phase: UpdateState["phase"], version: string | null = null) => {
    state = { ...state, phase, version };
    onChange(state);
  };

  /** Checks and downloads; tells whether that worked. */
  async function run(from: Updater) {
    // a version that is ready stays ready, until a newer one is
    const ready = state.phase === "ready" ? state.version : null;
    if (!ready) set("checking");
    try {
      const found = await from.checkForUpdates();
      if (found?.isUpdateAvailable) {
        const { version } = found.updateInfo;
        if (!ready) set("downloading", version);
        await found.downloadPromise;
        if (version !== ready) set("ready", version);
      } else if (!ready) set("current");
      return true;
    } catch (err) {
      if ((err as Error).message === NO_RELEASES) {
        if (!ready) set("unpublished");
        return true;
      }
      console.error("Could not check for updates:", (err as Error).message);
      if (!ready) set("failed");
      return false;
    }
  }

  function check() {
    if (!updater) return Promise.resolve(false);
    running ??= run(updater).finally(() => { running = null; });
    return running;
  }

  async function checkInBackground() {
    clearTimeout(retry);
    if (await check()) { retries = 0; return; }
    if (minutes && retries < MAX_RETRIES) {
      retry = setTimeout(checkInBackground, RETRY_MS * 2 ** retries++);
    }
  }

  return {
    get: () => state,
    /** The user asks for it: works when automatic checks are off, and always gives an answer. */
    check: async () => {
      if (updater) await check();
      else set("unsupported");
    },
    /** Check every so many minutes; 0 is never. */
    schedule: (every: number) => {
      minutes = every;
      clearInterval(interval);
      clearTimeout(retry);
      if (!updater || !minutes) return;
      interval = setInterval(() => { retries = 0; checkInBackground(); }, minutes * MINUTE);
    },
    /** The app started. */
    start: () => { if (updater && minutes) checkInBackground(); },
    /** The computer woke up. */
    wake: () => {
      if (!updater || !minutes) return;
      retries = 0;
      clearTimeout(retry);
      retry = setTimeout(checkInBackground, WAKE_MS);
    },
    stop: () => { clearInterval(interval); clearTimeout(retry); },
    /** Quit, install without asking anything, and start again. */
    install: () => { if (state.phase === "ready") updater?.quitAndInstall(true, true); },
  };
}
