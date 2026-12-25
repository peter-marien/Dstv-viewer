import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { BLOCK_CODES, parseDSTV } from "../src/dstv.ts";
import type { Hole, Marking } from "../src/dstv.ts";
import { sawAngles } from "../src/section.ts";
import { SAMPLE } from "../src/sample.ts";

const block = (...lines: string[]) => parseDSTV(["ST", ...lines, "EN"].join("\n"));
const pick = <T, K extends keyof T>(o: T, ...keys: K[]) => keys.map((k) => o[k]);

test("holes read the same with letters or spaces between the values", () => {
  const spaced = block("BO", "  v 100.00u 120.00s 18.00 12.00", "  v 100.00 120.00 26.00 0.00 l 60.00 26.00 45.00").holes;
  const compact = block("BO", "  v100.00u120.00s18.00 12.00", "  v100.00 120.00 26.00 0.00l60.00 26.00 45.00").holes;
  const values = (h: Hole) => pick(h, "face", "x", "y", "diameter", "depth", "slotTravel", "slotHeight", "slotAngle");
  assert.deepEqual(spaced.map(values), compact.map(values));
  assert.deepEqual(values(compact[0]), ["v", 100, 120, 18, 12, 0, 0, 0]);
  assert.deepEqual(values(compact[1]), ["v", 100, 120, 26, 0, 60, 26, 45]);
});

test("slots and rectangular holes start at their first circle", () => {
  const { holes } = block("BO", "  v 100.00 50.00 20.00 0.00l 60.00 0.00 0.00", "  v 100.00 50.00 20.00 0.00l 60.00 0.00 90.00",
    "  v 100.00 50.00 20.00 0.00l 60.00 40.00 0.00", "  v 100.00 50.00 20.00 0.00l 60.00 40.00 90.00", "  v 100.00 50.00 20.00");
  const values = (h: Hole) => [h.slotted, h.rectangular, h.totalLength, h.totalWidth, Math.round(h.centerX), Math.round(h.centerY)];
  assert.deepEqual(holes.map(values), [
    [true, false, 80, 20, 130, 50],
    [true, false, 80, 20, 100, 80],
    [true, true, 80, 60, 130, 70],
    [true, true, 80, 60, 80, 80],
    [false, false, 20, 20, 100, 50],
  ]);
});

test("a contour in compact notation keeps its points and face", () => {
  const { contours } = block("AK", "  o100.00u0.00 0.00", "  200.00 0.00 0.00", "  200.00 -50,5w0.00", "  100.00 0.00 0.00");
  assert.equal(contours[0].face, "o");
  assert.deepEqual(contours[0].pts, [{ x: 100, y: 0 }, { x: 200, y: 0 }, { x: 200, y: -50.5 }]);
});

test("markings in compact notation keep their text", () => {
  const { markings } = block("SI", "  v1150.00u210.00 90.00 10rB-101", "  v 1150.00u 210.00 90.00 10r B-101",
    "  o 5.00 6.00 0.00 10 101");
  const values = (m: Marking) => pick(m, "face", "x", "y", "angle", "size", "text");
  assert.deepEqual(values(markings[0]), ["v", 1150, 210, 90, 10, "B-101"]);
  assert.deepEqual(values(markings[1]), values(markings[0]));
  assert.deepEqual(values(markings[2]), ["o", 5, 6, 0, 10, "101"]);
});

test("the sample holds every block and hole type of the standard", () => {
  const m = parseDSTV(SAMPLE);
  const codes = new Set(m.blocks.map((b) => b.code));
  // VB and BR are recognised, but the standard does not have them
  const standard = BLOCK_CODES.filter((c) => c !== "VB" && c !== "BR");
  for (const c of [...standard, "PR", "IN", "E1", "B1", "S1", "A1", "I1", "P1", "K1"]) assert.ok(codes.has(c), c);
  for (const face of "vhou") {
    assert.ok(m.holes.some((h) => h.face === face), `hole on ${face}`);
    assert.ok(m.contours.some((c) => c.kind === "IK" && c.face === face), `cut-out on ${face}`);
    assert.ok(m.markings.some((k) => k.face === face), `marking on ${face}`);
  }
  assert.deepEqual(m.markings.map((k) => k.text), ["B-101", "H-1", "sample", "two words", "101"]);
  assert.equal(m.header.length, 2400);
});

test("the header cuts of the sample agree with its contour", () => {
  const m = parseDSTV(SAMPLE);
  const { start, end } = sawAngles(m).web;
  assert.equal(Math.round(start.angle), Math.abs(m.header.webStartCut));
  assert.equal(end.angle, m.header.webEndCut);
});

test("the built-in sample and the sample file are the same", () => {
  const file = fs.readFileSync(new URL("../samples/B-101_IPE300.nc1", import.meta.url), "utf8");
  assert.equal(file.replace(/\r/g, ""), SAMPLE);
});

test("blocks that are not drawn do not end up in the block above", () => {
  const m = parseDSTV(["ST", "BO", "  v 100.00 50.00 18.00", "PR", "  + 0.00 79.50 0.00", "IN", "  BESTELLER : X",
    "E1", "  0.00 0.00 90.00", "B1", "  1100.00u 53.00 18.00", "S1", "  100.00u 50.00 0.00 5 1/1", "EN"].join("\n"));
  assert.deepEqual(m.blocks.map((b) => b.code), ["ST", "BO", "PR", "IN", "E1", "B1", "S1", "EN"]);
  assert.equal(m.holes.length, 1);
  assert.equal(m.markings.length, 0);
});

test("a piece mark or free text that looks like a numbered code is not a block", () => {
  const lines = SAMPLE.split("\n");
  lines[2] = "E1";
  lines[4] = "B1";
  lines[21] = "  K1";
  const m = parseDSTV(lines.join("\n"));
  assert.equal(m.header.drawing, "E1");
  assert.equal(m.header.piece, "B1");
  assert.equal(m.header.profile, "IPE300");
  assert.equal(m.holes.length, parseDSTV(SAMPLE).holes.length);
});

test("powder and punch marks are paths that keep the face of the row above", () => {
  const { paths, warnings } = block("PU", "  o 100.00u 50.00 0.00", "    200.00 50.00 20.00", "KO", "  h 5.00 6.00 0.00", "P1", "  1.00 2.00 0.00");
  assert.deepEqual(paths.map((p) => pick(p, "kind", "face", "pts")), [
    ["PU", "o", [{ x: 100, y: 50 }, { x: 200, y: 50 }]],
    ["KO", "h", [{ x: 5, y: 6 }]],
  ]);
  assert.ok(warnings.some((w) => w.includes("arc radii")));
});
