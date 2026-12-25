/** The set of open files. No React in here: a reducer and its helpers. */

import { parseDSTV } from "./dstv.ts";
import type { PartModel } from "./dstv.ts";
import { SAMPLE } from "./sample.ts";

/** A part as opened; `key` is the identity of its path. */
export interface PartSource { key?: string | null; path?: string | null; name: string; text: string }

export interface ParsedPart {
  key: string | null;
  path: string | null;
  name: string;
  text: string;
  model: PartModel;
  isDstv: boolean;
  title: string;
  /** The id of the selected hole. */
  selected: number | null;
  /** Source lines of the hidden items. */
  hidden: ReadonlySet<number>;
  /** The sample that was opened without being asked for. */
  auto: boolean;
}

export interface OpenFile extends ParsedPart { id: string }

export interface FilesState { files: OpenFile[]; currentId: string; filter: string; nextId: number }

export type FilesAction =
  | { type: "add"; parts: ParsedPart[] }
  | { type: "add-sample" }
  | { type: "show"; id: string }
  | { type: "step"; by: number; wrap?: boolean }
  | { type: "close"; id?: string }
  | { type: "close-all" }
  | { type: "filter"; text: string }
  | { type: "select-hole"; hole: number | null }
  | { type: "hide-items"; lines: number[]; hide: boolean };

const SAMPLE_ID = "sample";
const NOTHING_HIDDEN: ReadonlySet<number> = new Set();
const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Reads a part. Done outside the reducer, which React may run twice. */
export function parsePart({ key, path, name, text }: PartSource): ParsedPart {
  const model = parseDSTV(text);
  const isDstv = model.blocks.some((b) => b.code === "ST");
  const piece = model.header.piece;
  return {
    key: key || null,
    path: path || null,
    name,
    text,
    model,
    isDstv,
    title: isDstv && piece !== "-" ? piece : name,
    selected: null,
    hidden: NOTHING_HIDDEN,
    auto: false,
  };
}

const sampleFile = (auto: boolean): OpenFile => ({
  ...parsePart({ name: "sample-IPE300.nc1", text: SAMPLE }), id: SAMPLE_ID, auto,
});

/** Only the built-in sample is open, and nobody asked for it. */
export const initialFiles = (): FilesState => ({
  files: [sampleFile(true)], currentId: SAMPLE_ID, filter: "", nextId: 1,
});

const compare = (a: OpenFile, b: OpenFile) =>
  natural.compare(a.title, b.title) || natural.compare(a.name, b.name)
  || natural.compare(a.path || "", b.path || "");

const matches = (file: OpenFile, filter: string) => {
  const q = filter.trim().toLowerCase();
  if (!q) return true;
  const profile = file.isDstv ? file.model.header.profile : "";
  return [file.title, profile, file.name].some((s) => s.toLowerCase().includes(q));
};

/** There is always one: the sample takes the place of the last file closed. */
export const currentFile = (state: FilesState) => state.files.find((f) => f.id === state.currentId)!;
export const visibleFiles = (state: FilesState) => state.files.filter((f) => matches(f, state.filter));

const changeCurrent = (state: FilesState, change: (f: OpenFile) => Partial<ParsedPart>): FilesState => ({
  ...state,
  files: state.files.map((f) => (f.id === state.currentId ? { ...f, ...change(f) } : f)),
});

/** With a path the path decides; without one, equal name and content is the same file. */
const isSame = (a: ParsedPart, b: ParsedPart) => (a.key || b.key ? a.key === b.key : a.name === b.name && a.text === b.text);

function add(state: FilesState, parts: ParsedPart[]): FilesState {
  if (!parts.length) return state;
  let { nextId } = state;
  const files = state.files.filter((f) => !f.auto);
  const added = new Set<string>();
  const refreshed = new Set<string>();

  for (const part of parts) {
    const at = files.findIndex((f) => f.id !== SAMPLE_ID && isSame(f, part));
    if (at < 0) {
      const id = `f${nextId++}`;
      files.push({ ...part, id });
      added.add(id);
    } else {
      const { id } = files[at];
      // unchanged content keeps its model, so the view and selection stay put
      if (files[at].text !== part.text) files[at] = { ...part, id };
      if (!added.has(id)) refreshed.add(id);
    }
  }

  files.sort(compare);
  const show = added.size ? added : refreshed;
  return { files, currentId: files.find((f) => show.has(f.id))!.id, filter: "", nextId };
}

/** The file `by` places away among the filtered ones; a hidden current file counts from its place. */
function neighbour(state: FilesState, by: number, wrap = false): OpenFile | null {
  const visible = visibleFiles(state);
  if (!visible.length) return null;
  let at = visible.findIndex((f) => f.id === state.currentId);
  if (at < 0) {
    const after = visible.findIndex((f) => state.files.indexOf(f) > state.files.indexOf(currentFile(state)));
    const next = after < 0 ? visible.length : after;
    at = by > 0 ? next - 1 : next;
  }
  const to = at + by;
  if (wrap) return visible[(to + visible.length) % visible.length];
  return visible[to] || null;
}

function close(state: FilesState, id: string): FilesState {
  const files = state.files.filter((f) => f.id !== id);
  if (!files.length) return { ...initialFiles(), nextId: state.nextId };
  let { currentId } = state;
  if (id === currentId) {
    const at = state.files.findIndex((f) => f.id === id);
    const next = neighbour(state, 1, false) || neighbour(state, -1, false)
      || files[Math.min(at, files.length - 1)];
    currentId = next.id;
  }
  // the list, and with it the filter box, is hidden for a single file
  return { ...state, files, currentId, filter: files.length > 1 ? state.filter : "" };
}

export function filesReducer(state: FilesState, action: FilesAction): FilesState {
  switch (action.type) {
    case "add": return add(state, action.parts);
    case "add-sample": {
      if (state.files.some((f) => f.id === SAMPLE_ID)) return { ...state, currentId: SAMPLE_ID };
      return { ...state, files: [...state.files, sampleFile(false)].sort(compare), currentId: SAMPLE_ID, filter: "" };
    }
    case "show": return { ...state, currentId: action.id };
    case "step": {
      const to = neighbour(state, action.by, action.wrap);
      return to ? { ...state, currentId: to.id } : state;
    }
    case "close": return close(state, action.id ?? state.currentId);
    case "close-all": return { ...initialFiles(), nextId: state.nextId };
    case "filter": return { ...state, filter: action.text };
    case "select-hole":
      return changeCurrent(state, () => ({ selected: action.hole }));
    // items are known by their source line, see items.js
    case "hide-items":
      return changeCurrent(state, (f) => {
        const hidden = new Set(f.hidden);
        action.lines.forEach((line) => (action.hide ? hidden.add(line) : hidden.delete(line)));
        return { hidden };
      });
    default: throw new Error(`Unknown action ${(action as FilesAction).type}`);
  }
}
