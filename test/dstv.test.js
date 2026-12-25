import test from "node:test";
import assert from "node:assert/strict";
import { parseDSTV } from "../src/dstv.js";
import { SAMPLE } from "../src/sample.js";

const block = (...lines) => parseDSTV(["ST", ...lines, "EN"].join("\n"));
const pick = (o, ...keys) => keys.map((k) => o[k]);

test("holes read the same with letters or spaces between the values", () => {
  const spaced = block("BO", "  v 100.00u 120.00s 18.00 12.00", "  v 100.00 120.00 26.00 0.00 l 60.00 26.00 45.00").holes;
  const compact = block("BO", "  v100.00u120.00s18.00 12.00", "  v100.00 120.00 26.00 0.00l60.00 26.00 45.00").holes;
  const values = (h) => pick(h, "face", "x", "y", "diameter", "depth", "slotTravel", "slotWidth", "slotAngle");
  assert.deepEqual(spaced.map(values), compact.map(values));
  assert.deepEqual(values(compact[0]), ["v", 100, 120, 18, 12, 0, 18, 0]);
  assert.deepEqual(values(compact[1]), ["v", 100, 120, 26, 0, 60, 26, 45]);
});

test("a contour in compact notation keeps its points and face", () => {
  const { contours } = block("AK", "  o100.00u0.00 0.00", "  200.00 0.00 0.00", "  200.00 -50,5w0.00", "  100.00 0.00 0.00");
  assert.equal(contours[0].face, "o");
  assert.deepEqual(contours[0].pts, [{ x: 100, y: 0 }, { x: 200, y: 0 }, { x: 200, y: -50.5 }]);
});

test("markings in compact notation keep their text", () => {
  const { markings } = block("SI", "  v1150.00u210.00 90.00 10rB-101", "  v 1150.00u 210.00 90.00 10r B-101",
    "  o 5.00 6.00 0.00 10 101");
  const values = (m) => pick(m, "face", "x", "y", "angle", "size", "text");
  assert.deepEqual(values(markings[0]), ["v", 1150, 210, 90, 10, "B-101"]);
  assert.deepEqual(values(markings[1]), values(markings[0]));
  assert.deepEqual(values(markings[2]), ["o", 5, 6, 0, 10, "101"]);
});

test("the sample still reads as before", () => {
  const m = parseDSTV(SAMPLE);
  assert.equal(m.holes.length, 13);
  assert.deepEqual(m.markings.map((k) => [k.text, k.x, k.y, k.angle, k.size]),
    [["B-101", 1150, 210, 0, 10], ["sample", 1100, 60, 0, 30]]);
  assert.deepEqual(m.warnings, []);
});
