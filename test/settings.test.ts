import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSettings, THEMES as STORED_THEMES, UPDATE_INTERVALS, WINDOW_COLORS } from "../electron/settings.ts";
import { PALETTES, resolveTheme, THEMES } from "../src/theme.ts";
import type { Palette, Theme } from "../src/theme.ts";

function tempFile(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dstv-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, "settings.json");
}

test("the theme starts as system and is kept across restarts", (t) => {
  const file = tempFile(t);
  const settings = createSettings(file);
  assert.equal(settings.get().theme, "system");
  assert.equal(settings.setTheme("light"), true);
  assert.equal(createSettings(file).get().theme, "light");
});

test("an unknown theme is refused, and a damaged file gives the defaults", (t) => {
  const file = tempFile(t);
  const settings = createSettings(file);
  assert.equal(settings.setTheme("pink"), false);
  assert.equal(settings.get().theme, "system");
  for (const text of ["not json", "null", '{"theme":"pink"}']) {
    fs.writeFileSync(file, text);
    assert.equal(createSettings(file).get().theme, "system");
  }
});

test("the update interval starts at an hour and is kept beside the theme", (t) => {
  const file = tempFile(t);
  const settings = createSettings(file);
  assert.equal(settings.get().updateInterval, 60);
  assert.equal(settings.setUpdateInterval(7), false);
  assert.equal(settings.setUpdateInterval(0), true);
  settings.setTheme("dark");
  assert.deepEqual(createSettings(file).get(), { theme: "dark", updateInterval: 0 });
  fs.writeFileSync(file, '{"theme":"dark"}');
  assert.deepEqual(createSettings(file).get(), { theme: "dark", updateInterval: 60 });
});

test("the settings screen offers the intervals that can be stored", () => {
  const screen = fs.readFileSync(new URL("../src/Settings.tsx", import.meta.url), "utf8");
  const offered = [...screen.matchAll(/\{ value: (\d+), label/g)].map((m) => Number(m[1]));
  assert.deepEqual(offered, [...UPDATE_INTERVALS]);
});

test("only system looks at the system", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});

test("the window, the stylesheet and the 3D view agree on themes and colours", () => {
  assert.deepEqual(THEMES.map((t) => t.id).sort(), [...STORED_THEMES].sort());
  const css = fs.readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  const shared = [...css.matchAll(/--([\w-]+): light-dark\((#\w+), (#\w+)\)/g)]
    .filter(([, name]) => name in PALETTES.dark);
  assert.equal(shared.length, 11);
  for (const [, name, light, dark] of shared) {
    assert.deepEqual([light, dark], [PALETTES.light[name as keyof Palette], PALETTES.dark[name as keyof Palette]], name);
  }
  for (const [theme, c] of Object.entries(WINDOW_COLORS)) {
    const { ink, paper, chalk } = PALETTES[theme as Theme];
    assert.deepEqual(c, { background: ink, titleBar: paper, symbols: chalk });
  }
});
