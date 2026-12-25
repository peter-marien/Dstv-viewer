/**
 * Explains the lines of a part file in plain words, for the Source tab.
 * Column layouts follow the DSTV standard for NC files, 7th edition.
 */
import { FACE_NAMES, blockHelp, readHole, readMarking, readRow, splitCode } from "./dstv.ts";
import type { DataRow, Face, MarkingText, PartModel, ProfileCode, Row } from "./dstv.ts";

/** The face a row is on, and how that is known. */
interface RowFace { face: Face; origin: "row" | "above" | "none" }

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
const ST_HELP_BY_CODE: Partial<Record<ProfileCode, Record<number, string>>> = {
  B: { 9: "Sheet width in mm", 10: "Flange width - not used for sheets", 12: "Sheet thickness in mm" },
  RU: { 9: "Diameter in mm" },
  RO: { 9: "Diameter in mm", 12: "Wall thickness in mm" },
  M: { 10: "Profile width in mm", 12: "Wall thickness in mm" },
};

const NOT_DRAWN = " (not drawn here)";
const HOLE_TYPES: Record<string, string> = { g: "Threaded", l: "Left-hand threaded", s: "Countersunk" };

const num = (v: number) => String(parseFloat(v.toFixed(2)));
const at = (x: number, y: number) => `x ${num(x)}, y ${num(y)}`;

/** The labels the standard gives for IN rows, which are always in German. */
const INFO_LABELS: Record<string, string> = {
  BESTELLER: "Customer",
  OBJEKT: "Object",
  PROJEKTLEITER: "Project manager",
  STARTTERMIN: "Start date",
  ENDTERMIN: "End date",
  GRUNDANSTRICH: "First coat of paint",
  DECKANSTRICH: "Final coat of paint",
  ENTZUNDERUNG: "Blasting",
  VERZINKUNG: "Galvanizing",
  "GEZEICHNET VON": "Drawn by",
  "GEZEICHNET AM": "Drawn on",
  "GEPRÜFT VON": "Checked by",
  "GEPRÜFT AM": "Checked on",
};

function faceName({ face, origin }: RowFace) {
  const known = FACE_NAMES[face];
  const name = known ? `the ${known.toLowerCase()}` : `face "${face}"`;
  if (origin === "row") return name;
  return `${name} (${origin === "above" ? "face from the row above" : "no face given"})`;
}

function holeHelp(row: DataRow, on: string, drawn: boolean) {
  const { nums, tags } = row;
  if (nums.length < 2) return null;
  const hole = readHole(row);
  const type = tags[1];
  if (type === "m") {
    return `Mark on ${on}, at ${at(nums[0], nums[1])}${hole && drawn ? "" : NOT_DRAWN}`;
  }
  if (!hole) return null;
  const kind = hole.rectangular ? "rectangular hole" : hole.slotted ? "slot" : "hole";
  const name = type && HOLE_TYPES[type] ? `${HOLE_TYPES[type]} ${kind}`
    : hole.slotted ? kind[0].toUpperCase() + kind.slice(1) : "Round hole";
  const size = hole.slotted
    ? `${num(hole.totalLength)} × ${num(hole.totalWidth)} mm`
    : `⌀${num(hole.diameter)} mm`;
  // the position in the file is the first circle, not the middle of the slot
  const first = hole.rectangular ? "first corner at" : hole.slotted ? "first end at" : "at";
  const parts = [`${name} ${size} on ${on}`, `${first} ${at(hole.x, hole.y)}`];
  if (hole.slotted) parts.push(`angle ${num(hole.slotAngle)}°`);
  parts.push(hole.depth ? `${num(hole.depth)} mm deep` : "right through");
  if (type === "s" && !hole.slotted && hole.slotAngle) parts.push(`countersink angle ${num(hole.slotAngle)}°`);
  return parts.join(", ") + (drawn ? "" : NOT_DRAWN);
}

/** AK, IK, PU and KO rows are all points along a path. */
function pointHelp(code: "AK" | "IK" | "PU" | "KO", row: DataRow, on: string, index: number, rows: Row[], onFace: boolean) {
  const { nums, tags } = row;
  if (nums.length < 2) return null;
  const contour = code === "AK" || code === "IK";
  const what = { AK: "Outer contour", IK: "Inner contour", PU: "Powder marking", KO: "Punch marking" }[code];
  const [x, y, radius = 0, ...weld] = nums;
  const parts = [`${what} ${contour ? "of" : "on"} ${on}, point ${index + 1} of ${rows.length}: ${at(x, y)}`];
  if (radius) parts.push(`arc radius ${num(radius)} mm${onFace ? " (drawn straight here)" : ""}`);
  if (contour && tags[1] === "t") parts.push("corner of a tangential notch");
  if (contour && tags[1] === "w") parts.push("corner of a notch with a drilled hole");
  for (let i = 0; i + 1 < weld.length; i += 2) {
    if (weld[i] || weld[i + 1]) parts.push(`welding preparation ${num(weld[i])}° over ${num(weld[i + 1])} mm`);
  }
  return parts.join(", ") + (onFace ? "" : NOT_DRAWN);
}

function markingHelp(marking: MarkingText | null, on: string, drawn: boolean) {
  if (!marking) return null;
  return `Marking “${marking.text}” on ${on}, at ${at(marking.x, marking.y)}, `
    + `${num(marking.size)} mm high, angle ${num(marking.angle)}°${drawn ? "" : NOT_DRAWN}`;
}

function cutHelp({ nums }: DataRow) {
  if (nums.length < 6) return null;
  const [x, y, z, ...normal] = nums;
  return `Cut through the point ${at(x, y)}, z ${num(z)}, facing direction (${normal.slice(0, 3).map(num).join(", ")})${NOT_DRAWN}`;
}

function toleranceHelp({ nums }: DataRow) {
  if (nums.length < 2) return null;
  const [a, b] = nums;
  return `Length tolerance from ${num(Math.min(a, b))} to ${num(Math.max(a, b))} mm${NOT_DRAWN}`;
}

function camberHelp({ nums }: DataRow, on: string) {
  if (nums.length < 2) return null;
  return `Camber on ${on}: ${num(nums[1])} mm at x ${num(nums[0])}${NOT_DRAWN}`;
}

function bendHelp({ nums }: DataRow) {
  if (nums.length < 5) return null;
  const [x1, y1, x2, y2, angle, radius] = nums;
  return `Bend along the line from ${at(x1, y1)} to ${at(x2, y2)}, angle ${num(angle)}°`
    + `${radius ? `, radius ${num(radius)} mm` : ""}${NOT_DRAWN}`;
}

function planeHelp({ nums }: DataRow, plane: number | null, index: number) {
  if (nums.length < 3 || index > 2) return null;
  const what = ["Origin of", "Point on the x axis of", "Point on the y axis of"][index];
  return `${what} extra plane ${plane}: ${at(nums[0], nums[1])}, z ${num(nums[2])}${NOT_DRAWN}`;
}

/** PR rows start with + for the outside of the section and - for a hollow in it. */
function sectionHelp(text: string, index: number, rows: Row[]) {
  const sign = text[0];
  const { nums } = readRow(text.replace(/^[+-]/, ""));
  if (!"+-".includes(sign) || nums.length < 2) return null;
  let first = index, last = index;
  while (first > 0 && rows[first - 1].text[0] === sign) first--;
  while (last < rows.length - 1 && rows[last + 1].text[0] === sign) last++;
  return `${sign === "+" ? "Outer" : "Inner"} outline of the profile section, `
    + `point ${index - first + 1} of ${last - first + 1}: y ${num(nums[0])}, z ${num(nums[1])}`
    + `${nums[2] ? `, arc radius ${num(nums[2])} mm` : ""}${NOT_DRAWN}`;
}

function infoHelp(text: string) {
  const [, label, value] = /^([^:]*?)\s*:\s*(.*)$/.exec(text) || [];
  if (!label) return `Information: ${text}`;
  return `${INFO_LABELS[label.toUpperCase()] || `Information “${label}”`}: ${value || "not filled in"}`;
}

/** Map of line index to its explanation; lines that cannot be explained are left out. */
export function lineHelp(model: PartModel) {
  const help = new Map<number, string>();
  const put = (line: number, text: string | null | undefined) => { if (text) help.set(line, text); };

  model.lineMeta.forEach((meta, line) => {
    if (meta?.kind === "block" && meta.code) put(line, blockHelp(meta.code));
    if (meta?.field != null) {
      put(line, ST_HELP_BY_CODE[model.header.profileCode]?.[meta.field] || ST_HELP[meta.field]);
    }
  });

  model.blocks.forEach(({ code, rows }) => {
    // rows of a numbered block lie on an extra plane, which has no face and is not drawn
    const { base, plane } = splitCode(code);
    const onFace = plane == null;
    // a row without a face is on the one above; the parser starts from the web front
    let face: RowFace = { face: "v", origin: "none" };
    rows.forEach(({ idx, text }, i) => {
      const row = readRow(text);
      if (row.face) face = { face: row.face, origin: "row" };
      else if (face.origin === "row") face = { ...face, origin: "above" };
      const on = onFace ? faceName(face) : `extra plane ${plane}`;
      switch (base) {
        case "BO": put(idx, holeHelp(row, on, onFace)); break;
        case "AK": case "IK": case "PU": case "KO": put(idx, pointHelp(base, row, on, i, rows, onFace)); break;
        case "SI": put(idx, markingHelp(readMarking(text), on, onFace)); break;
        case "SC": put(idx, cutHelp(row)); break;
        case "TO": put(idx, toleranceHelp(row)); break;
        case "UE": put(idx, camberHelp(row, on)); break;
        case "E": put(idx, planeHelp(row, plane, i)); break;
        case "PR": put(idx, sectionHelp(text, i, rows)); break;
        case "IN": put(idx, infoHelp(text)); break;
        case "KA": put(idx, bendHelp(row)); break;
        default:
      }
    });
  });
  return help;
}
