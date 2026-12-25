import test from "node:test";
import assert from "node:assert/strict";
import { parseDSTV } from "../src/dstv.ts";
import type { PartModel } from "../src/dstv.ts";
import { lineHelp } from "../src/lineHelp.ts";
import { SAMPLE } from "../src/sample.ts";

/** Typed as text for assert.match, which itself fails on undefined. */
const helpAt = (model: PartModel, line: number) => lineHelp(model).get(line) as string;
/** The explanations of the rows of one block. */
const helpOf = (code: string, ...rows: string[]) => {
  // the empty BO closes the header, whose fields may look like a block code
  const m = parseDSTV(["ST", "BO", code, ...rows, "EN"].join("\n"));
  return rows.map((_r, i) => helpAt(m, i + 3));
};

test("ST lines and keywords carry their meaning", () => {
  const m = parseDSTV(SAMPLE);
  assert.match(helpAt(m, 1), /^Order/);
  assert.match(helpAt(m, 9), /^Length/);
  assert.match(helpAt(m, 20), /^Flange cut angle at the end/);
  assert.match(helpAt(m, 0), /^Part header/);
  assert.match(helpAt(m, 24), /^Free text/);
  assert.match(helpAt(m, m.lines.indexOf("AK")), /^Outer contour/);
});

test("empty fields and comments do not shift the meanings", () => {
  const lines = SAMPLE.split("\n");
  lines[2] = "";
  lines.splice(1, 0, "** comment");
  const m = parseDSTV(lines.join("\n"));
  assert.equal(helpAt(m, 1), undefined);
  assert.match(helpAt(m, 3), /^Drawing/);
  assert.match(helpAt(m, 5), /^Piece mark/);
  assert.equal(m.header.piece, "B-101");
});

test("stray blank lines in the header are skipped", () => {
  const lines = SAMPLE.split("\n");
  lines.splice(1, 0, "");
  const m = parseDSTV(lines.join("\n"));
  assert.equal(helpAt(m, 1), undefined);
  assert.match(helpAt(m, 2), /^Order/);
  assert.equal(m.header.profile, "IPE300");
});

test("dimension meanings follow the profile code", () => {
  const lines = SAMPLE.split("\n");
  lines[8] = "  RO";
  const m = parseDSTV(lines.join("\n"));
  assert.match(helpAt(m, 10), /^Diameter/);
  assert.match(helpAt(m, 13), /^Wall thickness/);
});

test("every line of the sample is explained", () => {
  const m = parseDSTV(SAMPLE);
  const help = lineHelp(m);
  m.lines.forEach((text, i) => { if (text.trim() && !text.startsWith("**")) assert.ok(help.get(i), `line ${i + 1}: ${text}`); });
});

test("holes", () => {
  assert.deepEqual(helpOf("BO",
    "  v 340.00 150.00 22.00 0.00 0.00 0.00 0.00",
    "  1200.00 150.00 26.00 0.00 60.00 0.00 0.00",
    "  v 1050.00 80.00 10.00 0.00l 40.00 20.00 10.00",
    "  o 100.00u 100.00g 18.00 12.00",
    "  v 100.00u100.00s18.0 8.0 0.0 0.0 90.0",
    "  u 10.00 20.00m 0.00 0.00",
    "  v 10.00 20.00 0.00",
  ), [
    "Round hole ⌀22 mm on the web front, at x 340, y 150, right through",
    "Slot 86 × 26 mm on the web front (face from the row above), first end at x 1200, y 150, angle 0°, right through",
    "Rectangular hole 50 × 30 mm on the web front, first corner at x 1050, y 80, angle 10°, right through",
    "Threaded hole ⌀18 mm on the top flange, at x 100, y 100, 12 mm deep",
    "Countersunk hole ⌀18 mm on the web front, at x 100, y 100, 8 mm deep, countersink angle 90°",
    "Mark on the bottom flange, at x 10, y 20 (not drawn here)",
    undefined,
  ]);
});

test("contours", () => {
  assert.deepEqual(helpOf("AK",
    "  v 100.00u 0.00 0.00", "  100.00 140.00 -20.00", "  100.00 120.00w 0.00", "  80.00 120.00 0.00 45.00 5.00",
  ), [
    "Outer contour of the web front, point 1 of 4: x 100, y 0",
    "Outer contour of the web front (face from the row above), point 2 of 4: x 100, y 140, arc radius -20 mm (drawn straight here)",
    "Outer contour of the web front (face from the row above), point 3 of 4: x 100, y 120, corner of a notch with a drilled hole",
    "Outer contour of the web front (face from the row above), point 4 of 4: x 80, y 120, welding preparation 45° over 5 mm",
  ]);
});

test("markings", () => {
  assert.deepEqual(helpOf("SI", "  v 1150.00 210.00 0.00 0.00 10.00 B-101", "  5.00 6.00 90.00 10r 101"), [
    "Marking “B-101” on the web front, at x 1150, y 210, 10 mm high, angle 0°",
    "Marking “101” on the web front (face from the row above), at x 5, y 6, 10 mm high, angle 90°",
  ]);
});

test("marks and blocks that are not drawn", () => {
  assert.deepEqual([
    ...helpOf("PU", "  v 1.00 2.00 0.00"),
    ...helpOf("KO", "  o 1.00 2.00 5.00"),
    ...helpOf("SC", "  0.00 0.00 10.00 -1.00 0.00 0.50"),
    ...helpOf("TO", "  2.00 -1.00"),
    ...helpOf("UE", "  v 1200.00 15.00"),
    ...helpOf("KA", "  25.0 0.0 25.0 100.0 -90.0 15.0", "  225.0 0.0 225.0 100.0 90.0"),
    ...helpOf("VB", "  1.00 2.00"),
  ], [
    "Powder marking on the web front, point 1 of 1: x 1, y 2",
    "Punch marking on the top flange, point 1 of 1: x 1, y 2, arc radius 5 mm (drawn straight here)",
    "Cut through the point x 0, y 0, z 10, facing direction (-1, 0, 0.5) (not drawn here)",
    "Length tolerance from -1 to 2 mm (not drawn here)",
    "Camber on the web front: 15 mm at x 1200 (not drawn here)",
    "Bend along the line from x 25, y 0 to x 25, y 100, angle -90°, radius 15 mm (not drawn here)",
    "Bend along the line from x 225, y 0 to x 225, y 100, angle 90° (not drawn here)",
    undefined,
  ]);
});

test("custom profile sections and information", () => {
  assert.deepEqual(helpOf("PR", "  + 0.00 79.50 0.00", "  +48.00 79.50 5.00", "  - 90.00 20.00 0.00"), [
    "Outer outline of the profile section, point 1 of 2: y 0, z 79.5 (not drawn here)",
    "Outer outline of the profile section, point 2 of 2: y 48, z 79.5, arc radius 5 mm (not drawn here)",
    "Inner outline of the profile section, point 1 of 1: y 90, z 20 (not drawn here)",
  ]);
  assert.deepEqual(helpOf("IN", "  BESTELLER : Steel: Ltd", "  LOS : 4", "  GEPRÜFT AM :", "  loose"), [
    "Customer: Steel: Ltd", "Information “LOS”: 4", "Checked on: not filled in", "Information: loose",
  ]);
});

test("extra planes", () => {
  const m = parseDSTV(["ST", "  X", "BO", "E1", "  0.00 0.00 90.00", "  100.00 0.00 90.00",
    "  0.00 151.00 41.00", "B1", "  1100.00u 53.00 18.00", "A1", "  1.00 2.00 5.00", "S1", "  100.00u 50.00 0.00 5 1/1/14", "EN"].join("\n"));
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => helpAt(m, i)), [
    "Extra plane 1 - its origin and axes",
    "Origin of extra plane 1: x 0, y 0, z 90 (not drawn here)",
    "Point on the x axis of extra plane 1: x 100, y 0, z 90 (not drawn here)",
    "Point on the y axis of extra plane 1: x 0, y 151, z 41 (not drawn here)",
    "Holes - round and slotted, on extra plane 1",
    "Round hole ⌀18 mm on extra plane 1, at x 1100, y 53, right through (not drawn here)",
    "Outer contour - the sawn outline of a face, on extra plane 1",
    "Outer contour of extra plane 1, point 1 of 1: x 1, y 2, arc radius 5 mm (not drawn here)",
    "Marking text, on extra plane 1",
    "Marking “1/1/14” on extra plane 1, at x 100, y 50, 5 mm high, angle 0° (not drawn here)",
  ]);
});
