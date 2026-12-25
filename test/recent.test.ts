import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { RecentEntry } from "../electron/api.ts";
import { createRecent } from "../electron/recent.ts";

function tempDir(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dstv-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("recent keeps ten, newest first, without duplicates, across restarts", (t) => {
  const file = path.join(tempDir(t), "recent.json");
  const entry = (n: number): RecentEntry => ({ path: path.resolve(`/job/${n}.nc1`), kind: "file" });
  const recent = createRecent(file, () => {});
  for (let n = 1; n <= 12; n++) recent.add([entry(n)]);
  recent.add([entry(5)]);
  const again = createRecent(file, () => {}).list();
  assert.equal(again.length, 10);
  assert.deepEqual(again.slice(0, 2), [entry(5), entry(12)]);
  recent.remove(entry(5).path);
  assert.equal(recent.has(entry(5).path), false);
  recent.clear();
  assert.deepEqual(createRecent(file, () => {}).list(), []);
});

test("a damaged recent list starts empty", (t) => {
  const file = path.join(tempDir(t), "recent.json");
  fs.writeFileSync(file, "not json");
  assert.deepEqual(createRecent(file, () => {}).list(), []);
});
