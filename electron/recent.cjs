"use strict";

/** The Open Recent list, kept in a JSON file. No Electron in here. */

const fs = require("node:fs");
const path = require("node:path");
const { pathKey } = require("./parts.cjs");

const MAX_RECENT = 10;

/** @typedef {{path: string, kind: "file"|"folder"}} RecentEntry */

/**
 * @param {string} file where the list is stored
 * @param {() => void} onChange
 */
function createRecent(file, onChange) {
  /** @type {RecentEntry[]} newest first */
  let entries = [];
  try {
    const stored = JSON.parse(fs.readFileSync(file, "utf8"));
    entries = stored
      .filter((e) => typeof e?.path === "string" && (e.kind === "file" || e.kind === "folder"))
      .slice(0, MAX_RECENT);
  } catch { /* first run, or a damaged list: start empty */ }

  const update = (next) => {
    entries = next.slice(0, MAX_RECENT);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(entries, null, 2));
    } catch (err) {
      console.error("Could not save the recent list:", err.message);
    }
    onChange();
  };
  const without = (paths) => {
    const keys = new Set(paths.map(pathKey));
    return entries.filter((e) => !keys.has(pathKey(e.path)));
  };

  return {
    list: () => entries,
    has: (p) => entries.some((e) => pathKey(e.path) === pathKey(p)),
    /** @param {RecentEntry[]} opened */
    add: (opened) => { if (opened.length) update([...opened, ...without(opened.map((e) => e.path))]); },
    remove: (p) => update(without([p])),
    clear: () => update([]),
  };
}

module.exports = { createRecent, MAX_RECENT };
