import { useEffect, useState } from "react";
import type { DstvApi, UpdateState } from "../electron/api.ts";

/** Updating the app, for the notice and the settings; null in a browser. */
export function useUpdates(shell: DstvApi | undefined) {
  const [state, setState] = useState<UpdateState>({ supported: false, phase: "idle", version: null });
  const [interval, setInterval] = useState(60);
  /** The version the user put off; a newer one is announced again. */
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    if (!shell) return undefined;
    shell.getUpdateState().then(setState);
    shell.getSettings().then((s) => setInterval(s.updateInterval));
    return shell.onUpdateChanged(setState);
  }, [shell]);

  if (!shell) return null;
  return {
    state,
    /** The version to announce, if any. */
    notice: state.phase === "ready" && state.version !== dismissed ? state.version : null,
    dismiss: () => setDismissed(state.version),
    interval,
    changeInterval: (minutes: number) => { setInterval(minutes); shell.setUpdateInterval(minutes); },
    check: () => { shell.checkForUpdates(); },
    install: () => { shell.installUpdate(); },
    showNotes: () => { shell.showReleaseNotes(); },
  };
}

export type Updates = NonNullable<ReturnType<typeof useUpdates>>;
