import test from "node:test";
import assert from "node:assert/strict";
import { parseDSTV } from "../src/dstv.ts";
import type { PartModel } from "../src/dstv.ts";
import { currentFile, filesReducer, initialFiles } from "../src/files.ts";
import type { FilesAction } from "../src/files.ts";
import { blockSource, headerItems, sourceGroups } from "../src/items.ts";
import { SAMPLE } from "../src/sample.ts";

const group = (model: PartModel, id: string) => sourceGroups(model).find((g) => g.id === id)!;

test("every block of the sample is in the sidebar", () => {
  const m = parseDSTV(SAMPLE);
  const ids = sourceGroups(m).map((g) => g.id);
  assert.deepEqual(ids, ["BO", "SI", "AK", "IK", "PU", "KO", "SC", "KA", "UE", "TO", "PR", "IN", "plane-1", "plane-2"]);
  const rows = m.blocks.filter((b) => b.code === "BO").flatMap((b) => b.rows);
  assert.equal(group(m, "BO").items.length, rows.length);
  assert.equal(group(m, "IN").items.length, 13);
  assert.equal(group(m, "plane-1").items.length, 3 + 2 + 1 + 4);
  const lines = sourceGroups(m).flatMap((g) => g.items.map((i) => i.line));
  assert.equal(new Set(lines).size, lines.length);
});

test("each section names the blocks it comes from", () => {
  const m = parseDSTV("ST\nBO\n  v 1.00 2.00 3.00\nBO\n  o 1.00 2.00 3.00\nE1\n  0.00 0.00 9.00\nB1\n  1.00 2.00 3.00\nEN");
  assert.equal(group(m, "BO").source, "BO: Holes - round and slotted (lines 2, 4)");
  assert.equal(group(m, "plane-1").source,
    "E1: Extra plane 1 - its origin and axes (line 6)\nB1: Holes - round and slotted, on extra plane 1 (line 8)");
  assert.equal(blockSource(m, ["AK"]), "AK: not in this file");
});

test("only what the model shows can be hidden", () => {
  const m = parseDSTV(SAMPLE);
  const drawn = sourceGroups(m).filter((g) => g.items.some((i) => i.drawn)).map((g) => g.id);
  assert.deepEqual(drawn, ["BO", "SI", "AK", "IK", "PU", "KO"]);
  assert.equal(group(m, "BO").items.filter((i) => i.drawn).length, m.holes.length);
  assert.ok(group(m, "BO").items.some((i) => i.label === "Mark" && !i.drawn));
  // contours do not shape a round tube
  const tube = parseDSTV(SAMPLE.replace("\n  I\n", "\n  RO\n"));
  assert.ok(group(tube, "AK").items.every((i) => !i.drawn));
});

test("a row that cannot be read is listed as it is", () => {
  const m = parseDSTV("ST\nSC\n  1.00 2.00\nEN");
  assert.equal(group(m, "SC").items[0].label, "1.00 2.00");
});

test("header fields beside the profile dimensions are listed", () => {
  const values = Object.fromEntries(headerItems(parseDSTV(SAMPLE)).map((i) => [i.label, i.value]));
  assert.equal(values.Order, "PROJECT-4417");
  assert.equal(values["Saw length"], "2410 mm");
  assert.equal(values["Text 4"], "Text info 4");
});

test("items are hidden and shown again in the current file", () => {
  const hide = (lines: number[], hide: boolean): FilesAction => ({ type: "hide-items", lines, hide });
  const s = [hide([4, 5], true), hide([4], false)].reduce(filesReducer, initialFiles());
  assert.deepEqual([...currentFile(s).hidden], [5]);
  assert.equal(currentFile(initialFiles()).hidden.size, 0);
});
