import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shortcutsFor } from "../src/shortcuts.ts";
import type { Platform } from "../src/shortcuts.ts";

const listed = (platform: Platform) => shortcutsFor(platform).flatMap((g) => g.items.map((it) => it.keys.join("+")));

test("every shortcut of the menu is listed", () => {
  const main = readFileSync(new URL("../electron/main.ts", import.meta.url), "utf8");
  const inMenu = [...main.matchAll(/^(?!.*isDev).*accelerator: "([^"]+)"/gm)].map((m) => m[1]);
  assert.ok(inMenu.length > 10);
  const windows = listed({ isDesktop: true, isMac: false });
  const mac = listed({ isDesktop: true, isMac: true });
  for (const a of inMenu) {
    if (a.startsWith("Cmd+")) assert.ok(mac.includes(a.replace("Cmd", "⌘").replace("Alt", "⌥")), a);
    else assert.ok(windows.includes(a.replace("CmdOrCtrl", "Ctrl")), a);
  }
});

test("a browser lists only what works without the menu", () => {
  const groups = shortcutsFor({ isDesktop: false, isMac: false });
  assert.deepEqual(groups.map((g) => g.title), ["Parts", "Mouse in the model", "Hole list, on its bottom edge"]);
  assert.deepEqual(groups[0].items.map((it) => it.keys), [["↑ / ↓"]]);
});

test("macOS shows its own keys", () => {
  const mac = listed({ isDesktop: true, isMac: true });
  assert.ok(mac.includes("⌘+⇧+O"));
  assert.ok(mac.includes("⌃+⌘+F") && !mac.includes("F11"));
  assert.ok(!listed({ isDesktop: true, isMac: false }).some((k) => k.includes("Cmd")));
});
