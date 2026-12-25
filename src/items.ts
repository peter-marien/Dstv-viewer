/**
 * Everything a part file holds, grouped for the sidebar. No React in here.
 *
 * An item is known by its source line, which for a contour or path is the line of
 * its block code. `drawn` tells whether the model shows it, so whether it can be
 * hidden there.
 */
import { FACE_NAMES, blockHelp, readHole, readMarking, readRow, splitCode } from "./dstv.ts";
import type { Block, Hole, HoleShape, PartModel, Row } from "./dstv.ts";
import { platePlan, sectionOf } from "./section.ts";

/** What an item says, apart from its line. */
interface ItemText { label: string; detail: string }

interface BlockItem extends ItemText { line: number }

export interface Item extends BlockItem { drawn: boolean; hole?: Hole }

export interface ItemGroup { id: string; title: string; items: Item[] }

/** `source` names the blocks of the file the group comes from. */
export interface SourceGroup extends ItemGroup { source: string }

export interface HeaderItem { line: number; label: string; value: string }

/** ST fields the Profile section does not show already, by position. */
const HEADER_LABELS: Record<number, string> = {
  0: "Order", 1: "Drawing", 2: "Phase", 3: "Piece", 4: "Grade", 5: "Quantity",
  7: "Profile code", 13: "Fillet radius", 14: "Weight/m", 15: "Paint/m",
  16: "Web cut start", 17: "Web cut end", 18: "Flange cut start", 19: "Flange cut end",
  20: "Text 1", 21: "Text 2", 22: "Text 3", 23: "Text 4",
};
const HEADER_UNITS: Record<number, string> = { 13: " mm", 14: " kg", 15: " m²", 16: "°", 17: "°", 18: "°", 19: "°" };

/** Groups in sidebar order; numbered blocks get a group per extra plane after these. */
const GROUPS: [id: string, title: string][] = [
  ["BO", "Holes"],
  ["SI", "Markings"],
  ["AK", "Outer contours"],
  ["IK", "Inner contours"],
  ["PU", "Powder marks"],
  ["KO", "Punch marks"],
  ["SC", "Cuts"],
  ["KA", "Bends"],
  ["UE", "Camber"],
  ["TO", "Length tolerance"],
  ["PR", "Profile section"],
  ["IN", "Order information"],
  ["VB", "VB block"],
  ["BR", "BR block"],
];

const num = (v: number) => String(parseFloat(v.toFixed(2)));
const at = (x: number, y: number) => `x${x.toFixed(0)} y${y.toFixed(0)}`;
const range = (values: number[]) => {
  const min = values.reduce((a, b) => Math.min(a, b)), max = values.reduce((a, b) => Math.max(a, b));
  return min === max ? num(min) : `${num(min)} to ${num(max)}`;
};

export function holeLabel(h: HoleShape) {
  if (!h.slotted) return `⌀${h.diameter}`;
  const size = `${h.totalLength.toFixed(0)}×${h.totalWidth.toFixed(0)}`;
  return `${h.rectangular ? "rect" : "slot"} ${size} @ ${h.slotAngle}°`;
}

export function headerItems(model: PartModel) {
  const items: HeaderItem[] = [];
  model.lineMeta.forEach((meta, line) => {
    const text = model.lines[line].trim();
    if (meta?.field == null || !text) return;
    if (meta.field === 8) {
      const saw = readRow(text).nums[1];
      if (saw != null) items.push({ line, label: "Saw length", value: `${num(saw)} mm` });
    } else if (HEADER_LABELS[meta.field]) {
      items.push({ line, label: HEADER_LABELS[meta.field], value: text + (HEADER_UNITS[meta.field] || "") });
    }
  });
  return items;
}

/** A contour or a path of marks: one item for the whole block. */
function pathItem(rows: Row[], where: string): ItemText | null {
  const points = rows.map((r) => readRow(r.text).nums).filter((n) => n.length >= 2);
  if (!points.length) return null;
  return {
    label: where,
    detail: `${points.length} point${points.length === 1 ? "" : "s"} · x ${range(points.map((p) => p[0]))} · y ${range(points.map((p) => p[1]))}`,
  };
}

/** PR rows start with + for the outside of the section and - for a hollow in it. */
function sectionItems(rows: Row[]): BlockItem[] {
  const outlines: { sign: string; line: number; count: number }[] = [];
  rows.forEach(({ idx, text }) => {
    const last = outlines[outlines.length - 1];
    if (last?.sign === text[0]) last.count++;
    else outlines.push({ sign: text[0], line: idx, count: 1 });
  });
  return outlines.map(({ sign, line, count }) => ({
    line, label: sign === "-" ? "Hollow" : "Outline", detail: `${count} points`,
  }));
}

/** Label and detail of a single row, or null when the row does not hold what its block should. */
function rowItem(base: string, text: string, where: string, index: number): ItemText | null {
  const row = readRow(text);
  const { nums, tags } = row;
  switch (base) {
    case "BO": {
      const hole = readHole(row);
      if (hole) return { label: holeLabel(hole), detail: `${where} · ${at(hole.x, hole.y)}` };
      return nums.length < 2 ? null
        : { label: tags[1] === "m" ? "Mark" : "No diameter", detail: `${where} · ${at(nums[0], nums[1])}` };
    }
    case "SI": {
      const m = readMarking(text);
      return m && {
        label: m.text,
        detail: `${where} · ${at(m.x, m.y)} · ${m.size} mm${m.angle ? ` · ${m.angle}°` : ""}`,
      };
    }
    case "SC":
      return nums.length < 6 ? null : {
        label: `${at(nums[0], nums[1])} z${nums[2].toFixed(0)}`,
        detail: `direction ${nums.slice(3, 6).map(num).join(", ")}`,
      };
    case "KA":
      return nums.length < 5 ? null : {
        label: `${num(nums[4])}°${nums[5] ? ` · radius ${num(nums[5])} mm` : ""}`,
        detail: `${at(nums[0], nums[1])} to ${at(nums[2], nums[3])}`,
      };
    case "UE":
      return nums.length < 2 ? null : { label: `${num(nums[1])} mm`, detail: `${where} · x${nums[0].toFixed(0)}` };
    case "TO":
      return nums.length < 2 ? null : { label: `${range(nums.slice(0, 2))} mm`, detail: "" };
    case "E":
      return nums.length < 3 || index > 2 ? null : {
        label: ["Origin", "Point on x axis", "Point on y axis"][index],
        detail: `${at(nums[0], nums[1])} z${nums[2].toFixed(0)}`,
      };
    case "IN": {
      const [, label, value] = /^([^:]*?)\s*:\s*(.*)$/.exec(text) || [];
      return label ? { label: value || "-", detail: label } : null;
    }
    default: return null;
  }
}

const PLANE_KINDS: Record<string, string> = {
  BO: "Hole", SI: "Marking", AK: "Outer contour", IK: "Inner contour", PU: "Powder marks", KO: "Punch marks",
};

function blockItems({ code, headerLine, rows }: Block): BlockItem[] {
  const { base, plane } = splitCode(code);
  if (base === "PR") return sectionItems(rows);
  if (["AK", "IK", "PU", "KO"].includes(base)) {
    const face = rows.map((r) => readRow(r.text).face).filter(Boolean).pop() || "v";
    const item = pathItem(rows, plane == null ? FACE_NAMES[face] || face : PLANE_KINDS[base]);
    return item ? [{ line: headerLine, ...item }] : [];
  }
  let face = "v";
  return rows.map(({ idx, text }, i) => {
    face = readRow(text).face || face;
    const where = plane == null ? FACE_NAMES[face] || face : PLANE_KINDS[base];
    // a row that cannot be read is still in the file, so show it as it is
    return { line: idx, ...(rowItem(base, text, where, i) || { label: text, detail: "" }) };
  });
}

/** Source lines of the items the model shows. */
function drawnLines(model: PartModel) {
  const section = sectionOf(model.header);
  const lines = new Set(model.holes.map((h) => h.line));
  model.markings.forEach((m) => { if (FACE_NAMES[m.face]) lines.add(m.line); });
  model.paths.forEach((p) => { if (FACE_NAMES[p.face]) lines.add(p.line); });
  if (section.flat) {
    platePlan(model.contours, section).forEach(({ outer, cutouts }) => {
      [outer, ...cutouts].forEach((c) => { if (c) lines.add(c.line); });
    });
  }
  return lines;
}

/** Which blocks of the file a section comes from, one line of text per block code. */
export function blockSource(model: PartModel, codes: string[]) {
  return codes.map((code) => {
    const lines = model.blocks.filter((b) => b.code === code).map((b) => b.headerLine + 1);
    if (!lines.length) return `${code}: not in this file`;
    const shown = lines.slice(0, 6).join(", ");
    const more = lines.length > 6 ? ` and ${lines.length - 6} more` : "";
    return `${code}: ${blockHelp(code)} (${lines.length > 1 ? "lines" : "line"} ${shown}${more})`;
  }).join("\n");
}

/** The groups that have items, in sidebar order. */
export function sourceGroups(model: PartModel): SourceGroup[] {
  const drawn = drawnLines(model);
  const holes = new Map(model.holes.map((h) => [h.line, h]));
  const groups = new Map(GROUPS.map(([id, title]): [string, ItemGroup] => [id, { id, title, items: [] }]));
  const planes = new Map<number, ItemGroup>();

  model.blocks.forEach((block) => {
    const { plane } = splitCode(block.code);
    let group = groups.get(block.code);
    if (plane != null) {
      if (!planes.has(plane)) planes.set(plane, { id: `plane-${plane}`, title: `Extra plane ${plane}`, items: [] });
      group = planes.get(plane);
    }
    blockItems(block).forEach((item) => {
      group?.items.push({ ...item, drawn: drawn.has(item.line), hole: holes.get(item.line) });
    });
  });
  const extra = [...planes.keys()].sort().map((p) => planes.get(p)!);
  const codesOf = (id: string) => [...new Set(model.blocks.map((b) => b.code))]
    .filter((code) => code === id || id === `plane-${splitCode(code).plane}`);
  return [...groups.values(), ...extra].filter((g) => g.items.length)
    .map((g) => ({ ...g, source: blockSource(model, codesOf(g.id)) }));
}
