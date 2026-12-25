import test from "node:test";
import assert from "node:assert/strict";
import { currentFile, filesReducer, initialFiles, parsePart, visibleFiles } from "../src/files.ts";
import type { FilesAction, FilesState, ParsedPart } from "../src/files.ts";
import { SAMPLE } from "../src/sample.ts";

const text = (piece: string, profile = "IPE300") => SAMPLE.replace("B-101", piece).replace("IPE300", profile);
const part = (piece: string, { path = `/job/${piece}.nc1`, profile }: { path?: string; profile?: string } = {}) =>
  parsePart({ key: path, path, name: path.split("/").pop()!, text: text(piece, profile) });
const run = (...actions: FilesAction[]) => actions.reduce(filesReducer, initialFiles());
const add = (...parts: ParsedPart[]): FilesAction => ({ type: "add", parts });
const titles = (s: FilesState) => s.files.map((f) => f.title);
const shown = (s: FilesState) => currentFile(s).title;

test("starts with the sample, which gives way to a real file", () => {
  assert.equal(shown(initialFiles()), "B-101");
  assert.deepEqual(titles(run(add(part("A-1")))), ["A-1"]);
});

test("a sample added by hand stays", () => {
  const s = run(add(part("A-1")), { type: "add-sample" }, add(part("A-2")));
  assert.deepEqual(titles(s), ["A-1", "A-2", "B-101"]);
});

test("sorts naturally and shows the first new file", () => {
  const s = run(add(part("B-1")), add(part("B-10"), part("B-2")));
  assert.deepEqual(titles(s), ["B-1", "B-2", "B-10"]);
  assert.equal(shown(s), "B-2");
});

test("reopening refreshes from disk and shows the file", () => {
  const p = "/job/x.nc1";
  const s = run(add(part("B-1", { path: p })), add(part("B-2")), add(part("B-9", { path: p })));
  assert.deepEqual(titles(s), ["B-2", "B-9"]);
  assert.equal(shown(s), "B-9");
});

test("reopening unchanged content keeps the model and the selection", () => {
  const before = run(add(part("B-1")), { type: "select-hole", hole: 3 });
  const after = filesReducer(before, add(part("B-1")));
  assert.equal(currentFile(after).model, currentFile(before).model);
  assert.equal(currentFile(after).selected, 3);
});

test("same name in another folder is another file", () => {
  assert.equal(run(add(part("B-1", { path: "/a/x.nc1" }), part("B-1", { path: "/b/x.nc1" }))).files.length, 2);
});

test("without paths, name and content decide", () => {
  const plain = (piece: string) => parsePart({ name: "x.nc1", text: text(piece) });
  assert.equal(run(add(plain("B-1")), add(plain("B-1"))).files.length, 1);
  assert.equal(run(add(plain("B-1")), add(plain("B-2"))).files.length, 2);
});

test("selection is kept per file", () => {
  const s = run(add(part("B-1"), part("B-2")), { type: "select-hole", hole: 5 }, { type: "step", by: 1 });
  assert.equal(currentFile(s).selected, null);
  assert.equal(currentFile(filesReducer(s, { type: "step", by: -1 })).selected, 5);
});

test("filter matches piece mark, profile and file name; stepping stays inside it", () => {
  const s = run(add(part("B-1"), part("B-2", { profile: "HEA200" }), part("B-3")), { type: "filter", text: "ipe" });
  assert.deepEqual(visibleFiles(s).map((f) => f.title), ["B-1", "B-3"]);
  assert.equal(shown(filesReducer(s, { type: "step", by: 1 })), "B-3");
  assert.equal(shown(filesReducer(s, { type: "step", by: -1 })), "B-1");
  assert.equal(shown(filesReducer(s, { type: "step", by: -1, wrap: true })), "B-3");
});

test("a current file hidden by the filter stays, and steps from its own place", () => {
  const s = run(add(part("B-1"), part("B-2", { profile: "HEA200" }), part("B-3")),
    { type: "step", by: 1 }, { type: "filter", text: "ipe" });
  assert.equal(shown(s), "B-2");
  assert.equal(shown(filesReducer(s, { type: "step", by: 1 })), "B-3");
  assert.equal(shown(filesReducer(s, { type: "step", by: -1 })), "B-1");
});

test("closing shows the next file, or the previous after the last", () => {
  let s = run(add(part("B-1"), part("B-2"), part("B-3")), { type: "step", by: 1 }, { type: "close" });
  assert.equal(shown(s), "B-3");
  s = filesReducer(s, { type: "close" });
  assert.equal(shown(s), "B-1");
  s = filesReducer(s, { type: "close" });
  assert.equal(currentFile(s).auto, true);
});

test("closing the only match of a filter falls back to the whole list", () => {
  const s = run(add(part("B-1"), part("B-2", { profile: "HEA200" }), part("B-3")),
    { type: "step", by: 1 }, { type: "filter", text: "hea" }, { type: "close" });
  assert.equal(shown(s), "B-3");
});

test("closing another file leaves the current one", () => {
  const s = run(add(part("B-1"), part("B-2")));
  assert.equal(shown(filesReducer(s, { type: "close", id: s.files[1].id })), "B-1");
});

test("a file without an ST header is listed under its file name", () => {
  const p = parsePart({ name: "notes.nc", text: "hello" });
  assert.equal(p.isDstv, false);
  assert.equal(p.title, "notes.nc");
});
