/** Turning paths into parts. No Electron in here, so it runs under node --test. */

import fs from "node:fs/promises";
import path from "node:path";
import type { PartFile, RecentEntry } from "./api.ts";

const PART_EXT = /\.(nc1?|dstv)$/i;
/** Files read at the same time; keeps big folders clear of the open-file limit. */
const READ_BATCH = 32;

/** Identity of a path: Windows paths that differ only in case are the same file. */
export function pathKey(p: string) {
  const full = path.resolve(p);
  return process.platform === "win32" ? full.toLowerCase() : full;
}

/** All part files named in an argv array, resolved against the caller's folder. */
export function pathsFromArgv(argv: string[], cwd: string) {
  return argv
    .slice(1)
    .filter((a) => !a.startsWith("-") && /\.(nc1?|dstv|txt)$/i.test(a))
    .map((a) => path.resolve(cwd, a));
}

/** Part files directly inside a folder. Subfolders are not searched. */
async function listFolder(folder: string) {
  const names = await fs.readdir(folder);
  const files = await Promise.all(names.filter((n) => PART_EXT.test(n)).map(async (n) => {
    const p = path.join(folder, n);
    try { return (await fs.stat(p)).isDirectory() ? null : p; } catch { return p; }
  }));
  return files.filter((f) => f !== null);
}

export interface CollectedParts {
  parts: PartFile[];
  failed: { path: string; name: string; missing: boolean }[];
  emptyFolders: string[];
  /** What the user picked: a folder is one entry, not its files. */
  opened: RecentEntry[];
}

/** Read files and folders into parts. One bad path never stops the others. */
export async function collectParts(
  paths: string[],
  confirmFolder: (folder: string, count: number) => Promise<boolean>,
): Promise<CollectedParts> {
  const result: CollectedParts = { parts: [], failed: [], emptyFolders: [], opened: [] };
  const fail = (p: string, err: unknown) =>
    result.failed.push({ path: p, name: path.basename(p), missing: (err as NodeJS.ErrnoException).code === "ENOENT" });

  const queue = new Map<string, { path: string; picked: boolean }>();
  for (const given of paths) {
    const p = path.resolve(given);
    try {
      if ((await fs.stat(p)).isDirectory()) {
        const files = await listFolder(p);
        if (!files.length) { result.emptyFolders.push(p); continue; }
        if (!(await confirmFolder(p, files.length))) continue;
        result.opened.push({ path: p, kind: "folder" });
        for (const f of files) {
          if (!queue.has(pathKey(f))) queue.set(pathKey(f), { path: f, picked: false });
        }
      } else {
        queue.set(pathKey(p), { path: p, picked: true });
      }
    } catch (err) {
      fail(p, err);
    }
  }

  const entries = [...queue];
  for (let i = 0; i < entries.length; i += READ_BATCH) {
    const batch = entries.slice(i, i + READ_BATCH);
    const reads = await Promise.allSettled(batch.map(([, e]) => fs.readFile(e.path, "utf8")));
    reads.forEach((r, n) => {
      const [key, entry] = batch[n];
      if (r.status === "rejected") { fail(entry.path, r.reason); return; }
      result.parts.push({ key, path: entry.path, name: path.basename(entry.path), text: r.value });
      if (entry.picked) result.opened.push({ path: entry.path, kind: "file" });
    });
  }
  return result;
}
