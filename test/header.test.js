import test from "node:test";
import assert from "node:assert/strict";
import { parseDSTV } from "../src/dstv.js";
import { SAMPLE } from "../src/sample.js";

const helpAt = (model, line) => model.lineMeta[line]?.help;

test("ST lines carry their meaning, other lines do not", () => {
  const m = parseDSTV(SAMPLE);
  assert.match(helpAt(m, 1), /^Order/);
  assert.match(helpAt(m, 9), /^Length/);
  assert.match(helpAt(m, 20), /^Flange cut angle at the end/);
  assert.equal(helpAt(m, 0), undefined);
  assert.equal(helpAt(m, 22), undefined);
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
