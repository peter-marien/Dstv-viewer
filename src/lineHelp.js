/**
 * Explains the lines of a part file in plain words, for the Source tab.
 * Column layouts follow the DSTV standard for NC files, 7th edition.
 */
import { BLOCK_HELP, FACE_NAMES, readRow } from "./dstv.js";

/** Meaning of the ST lines, in file order. */
const ST_HELP = [
  "Order number",
  "Drawing number",
  "Phase number",
  "Piece mark",
  "Steel grade",
  "Quantity of pieces",
  "Profile name",
  "Profile code - I, L, U, B (sheet), RU (round bar), RO (round tube), M (rectangular tube), C, T or SO (special)",
  "Length in mm - a second value, if present, is the saw length",
  "Profile height in mm",
  "Flange width in mm",
  "Flange thickness in mm",
  "Web thickness in mm",
  "Fillet radius in mm",
  "Weight in kg per metre",
  "Painting surface in m² per metre",
  "Web cut angle at the start, in degrees (0 = square)",
  "Web cut angle at the end, in degrees (0 = square)",
  "Flange cut angle at the start, in degrees (0 = square)",
  "Flange cut angle at the end, in degrees (0 = square)",
  "Free text about the piece (1 of 4)",
  "Free text about the piece (2 of 4)",
  "Free text about the piece (3 of 4)",
  "Free text about the piece (4 of 4)",
];

/** Dimension lines that mean something else for some profile codes. */
const ST_HELP_BY_CODE = {
  B: { 9: "Sheet width in mm", 10: "Flange width - not used for sheets", 12: "Sheet thickness in mm" },
  RU: { 9: "Diameter in mm" },
  RO: { 9: "Diameter in mm", 12: "Wall thickness in mm" },
  M: { 10: "Profile width in mm", 12: "Wall thickness in mm" },
};

const NOT_DRAWN = " (not drawn here)";
const HOLE_TYPES = { g: "Threaded", l: "Left-hand threaded", s: "Countersunk" };

const num = (v) => String(parseFloat(v.toFixed(2)));
const at = (x, y) => `x ${num(x)}, y ${num(y)}`;

function faceName({ face, origin }) {
  const name = FACE_NAMES[face] ? `the ${FACE_NAMES[face].toLowerCase()}` : `face "${face}"`;
  if (origin === "row") return name;
  return `${name} (${origin === "above" ? "face from the row above" : "no face given"})`;
}

function holeHelp(row, on, hole) {
  const { nums, tags } = row;
  if (nums.length < 2) return null;
  const type = tags[1];
  if (type === "m") {
    return `Mark on ${on}, at ${at(nums[0], nums[1])}${hole ? "" : NOT_DRAWN}`;
  }
  if (!hole) return null;
  const kind = hole.slotted ? "slot" : "hole";
  const name = HOLE_TYPES[type] ? `${HOLE_TYPES[type]} ${kind}` : hole.slotted ? "Slot" : "Round hole";
  const size = hole.slotted
    ? `${num(hole.totalLength)} × ${num(hole.slotWidth)} mm`
    : `⌀${num(hole.diameter)} mm`;
  const parts = [`${name} ${size} on ${on}`, `at ${at(hole.x, hole.y)}`];
  if (hole.slotted) parts.push(`angle ${num(hole.slotAngle)}°`);
  parts.push(hole.depth ? `${num(hole.depth)} mm deep` : "right through");
  if (type === "s" && !hole.slotted && hole.slotAngle) parts.push(`countersink angle ${num(hole.slotAngle)}°`);
  return parts.join(", ");
}

/** AK, IK, PU and KO rows are all points along a path. */
function pointHelp(code, row, on, index, rows) {
  const { nums, tags } = row;
  if (nums.length < 2) return null;
  const contour = code === "AK" || code === "IK";
  const what = { AK: "Outer contour", IK: "Inner contour", PU: "Powder marking", KO: "Punch marking" }[code];
  const [x, y, radius = 0, ...weld] = nums;
  const parts = [`${what} ${contour ? "of" : "on"} ${on}, point ${index + 1} of ${rows.length}: ${at(x, y)}`];
  if (radius) parts.push(`arc radius ${num(radius)} mm${contour ? " (drawn straight here)" : ""}`);
  if (contour && tags[1] === "t") parts.push("corner of a tangential notch");
  if (contour && tags[1] === "w") parts.push("corner of a notch with a drilled hole");
  for (let i = 0; i + 1 < weld.length; i += 2) {
    if (weld[i] || weld[i + 1]) parts.push(`welding preparation ${num(weld[i])}° over ${num(weld[i + 1])} mm`);
  }
  return parts.join(", ") + (contour ? "" : NOT_DRAWN);
}

function markingHelp(marking, on) {
  if (!marking) return null;
  return `Marking “${marking.text}” on ${on}, at ${at(marking.x, marking.y)}, `
    + `${num(marking.size)} mm high, angle ${num(marking.angle)}°`;
}

function cutHelp({ nums }) {
  if (nums.length < 6) return null;
  const [x, y, z, ...normal] = nums;
  return `Cut through the point ${at(x, y)}, z ${num(z)}, facing direction (${normal.slice(0, 3).map(num).join(", ")})${NOT_DRAWN}`;
}

function toleranceHelp({ nums }) {
  if (nums.length < 2) return null;
  const [a, b] = nums;
  return `Length tolerance from ${num(Math.min(a, b))} to ${num(Math.max(a, b))} mm${NOT_DRAWN}`;
}

function camberHelp({ nums }, on) {
  if (nums.length < 2) return null;
  return `Camber on ${on}: ${num(nums[1])} mm at x ${num(nums[0])}${NOT_DRAWN}`;
}

function bendHelp({ nums }) {
  if (nums.length < 5) return null;
  const [x1, y1, x2, y2, angle, radius] = nums;
  return `Bend along the line from ${at(x1, y1)} to ${at(x2, y2)}, angle ${num(angle)}°`
    + `${radius ? `, radius ${num(radius)} mm` : ""}${NOT_DRAWN}`;
}

/** Map of line index to its explanation; lines that cannot be explained are left out. */
export function lineHelp(model) {
  const help = new Map();
  const put = (line, text) => { if (text) help.set(line, text); };
  const holes = new Map(model.holes.map((h) => [h.line, h]));
  const markings = new Map(model.markings.map((m) => [m.line, m]));

  model.lineMeta.forEach((meta, line) => {
    if (meta?.kind === "block") put(line, BLOCK_HELP[meta.code]);
    if (meta?.field != null) {
      put(line, ST_HELP_BY_CODE[model.header.profileCode]?.[meta.field] || ST_HELP[meta.field]);
    }
  });

  model.blocks.forEach(({ code, rows }) => {
    // a row without a face is on the one above; the parser starts from the web front
    let face = { face: "v", origin: "none" };
    rows.forEach(({ idx, text }, i) => {
      const row = readRow(text);
      if (row.face) face = { face: row.face, origin: "row" };
      else if (face.origin === "row") face = { ...face, origin: "above" };
      const on = faceName(face);
      switch (code) {
        case "BO": put(idx, holeHelp(row, on, holes.get(idx))); break;
        case "AK": case "IK": case "PU": case "KO": put(idx, pointHelp(code, row, on, i, rows)); break;
        case "SI": put(idx, markingHelp(markings.get(idx), on)); break;
        case "SC": put(idx, cutHelp(row)); break;
        case "TO": put(idx, toleranceHelp(row)); break;
        case "UE": put(idx, camberHelp(row, on)); break;
        case "KA": put(idx, bendHelp(row)); break;
        default:
      }
    });
  });
  return help;
}
