/** The set of open files. No React in here: a reducer and its helpers. */

import { parseDSTV } from "./dstv.js";
import { SAMPLE } from "./sample.js";

const SAMPLE_ID = "sample";
const NOTHING_HIDDEN = new Set();
const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * A part as opened: `{key?, path?, name, text}`. Parsed outside the reducer, which
 * React may run twice.
 */
export function parsePart({ key, path, name, text }) {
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

const sampleFile = (auto) => ({
  ...parsePart({ name: "sample-IPE300.nc1", text: SAMPLE }), id: SAMPLE_ID, auto,
});

/** Only the built-in sample is open, and nobody asked for it. */
export const initialFiles = () => ({
  files: [sampleFile(true)], currentId: SAMPLE_ID, filter: "", nextId: 1,
});

const compare = (a, b) =>
  natural.compare(a.title, b.title) || natural.compare(a.name, b.name)
  || natural.compare(a.path || "", b.path || "");

const matches = (file, filter) => {
  const q = filter.trim().toLowerCase();
  if (!q) return true;
  const profile = file.isDstv ? file.model.header.profile : "";
  return [file.title, profile, file.name].some((s) => s.toLowerCase().includes(q));
};

export const currentFile = (state) => state.files.find((f) => f.id === state.currentId);
export const visibleFiles = (state) => state.files.filter((f) => matches(f, state.filter));

const changeCurrent = (state, change) => ({
  ...state,
  files: state.files.map((f) => (f.id === state.currentId ? { ...f, ...change(f) } : f)),
});

/** With a path the path decides; without one, equal name and content is the same file. */
const isSame = (a, b) => (a.key || b.key ? a.key === b.key : a.name === b.name && a.text === b.text);

function add(state, parts) {
  if (!parts.length) return state;
  let { nextId } = state;
  const files = state.files.filter((f) => !f.auto);
  const added = new Set();
  const refreshed = new Set();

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
  return { files, currentId: files.find((f) => show.has(f.id)).id, filter: "", nextId };
}

/** The file `by` places away among the filtered ones; a hidden current file counts from its place. */
function neighbour(state, by, wrap) {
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

function close(state, id) {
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

export function filesReducer(state, action) {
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
    default: throw new Error(`Unknown action ${action.type}`);
  }
}
