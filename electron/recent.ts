/** The Open Recent list, kept in a JSON file. No Electron in here. */

import fs from "node:fs";
import path from "node:path";
import type { RecentEntry } from "./api.ts";
import { pathKey } from "./parts.ts";

const MAX_RECENT = 10;

/** `file` is where the list is stored. */
export function createRecent(file: string, onChange: () => void) {
  /** newest first */
  let entries: RecentEntry[] = [];
  try {
    const stored: RecentEntry[] = JSON.parse(fs.readFileSync(file, "utf8"));
    entries = stored
      .filter((e) => typeof e?.path === "string" && (e.kind === "file" || e.kind === "folder"))
      .slice(0, MAX_RECENT);
  } catch { /* first run, or a damaged list: start empty */ }

  const update = (next: RecentEntry[]) => {
    entries = next.slice(0, MAX_RECENT);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(entries, null, 2));
    } catch (err) {
      console.error("Could not save the recent list:", (err as Error).message);
    }
    onChange();
  };
  const without = (paths: string[]) => {
    const keys = new Set(paths.map(pathKey));
    return entries.filter((e) => !keys.has(pathKey(e.path)));
  };

  return {
    list: () => entries,
    has: (p: string) => entries.some((e) => pathKey(e.path) === pathKey(p)),
    add: (opened: RecentEntry[]) => { if (opened.length) update([...opened, ...without(opened.map((e) => e.path))]); },
    remove: (p: string) => update(without([p])),
    clear: () => update([]),
  };
}
