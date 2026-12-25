import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { collectParts, pathsFromArgv } from "../electron/parts.ts";

function tempDir(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dstv-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const write = (dir: string, ...names: string[]) => names.map((n) => {
  const p = path.join(dir, n);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, n);
  return p;
});
const yes = async () => true;

test("a folder gives its part files only, as one opened entry", async (t) => {
  const dir = tempDir(t);
  write(dir, "a.nc1", "b.NC", "c.dstv", "d.txt", "sub/e.nc1");
  const r = await collectParts([dir], yes);
  assert.deepEqual(r.parts.map((p) => p.name).sort(), ["a.nc1", "b.NC", "c.dstv"]);
  assert.deepEqual(r.opened, [{ path: dir, kind: "folder" }]);
});

test("declining a folder opens nothing", async (t) => {
  const dir = tempDir(t);
  write(dir, "a.nc1", "b.nc1");
  let asked: number | undefined;
  const r = await collectParts([dir], async (_f, n) => { asked = n; return false; });
  assert.equal(asked, 2);
  assert.deepEqual([r.parts, r.opened], [[], []]);
});

test("a missing file does not stop the others", async (t) => {
  const dir = tempDir(t);
  const [a] = write(dir, "a.nc1");
  const r = await collectParts([path.join(dir, "gone.nc1"), a, a], yes);
  assert.equal(r.parts.length, 1);
  assert.deepEqual(r.failed.map((f) => [f.name, f.missing]), [["gone.nc1", true]]);
});

test("a folder without parts is reported", async (t) => {
  const dir = tempDir(t);
  assert.deepEqual((await collectParts([dir], yes)).emptyFolders, [dir]);
});

test("argv keeps every part path and skips switches and the app itself", () => {
  const cwd = path.resolve("/job");
  assert.deepEqual(pathsFromArgv(["app.exe", ".", "--dev", "a.nc1", "b.nc"], cwd),
    [path.join(cwd, "a.nc1"), path.join(cwd, "b.nc")]);
});
