/**
 * DSTV / NC1 parser.
 *
 * Block codes that matter here:
 *   ST  part header (profile, dimensions, header cut angles)
 *   BO  holes - round when the slot travel field is zero, slotted when it is not
 *   AK  outer contour of a face (this is where the real saw angles live)
 *   IK  inner contour - cut-outs
 *   SI  marking text
 *   PU  powder marks, KO  punch marks - paths on a face
 *
 * PR (profile section), IN (information) and the numbered blocks are recognised but
 * not drawn: E1 defines an extra plane, B1 holds the holes on it, S1 its markings.
 *
 * Face codes: v = web front, h = web back, o = top flange, u = bottom flange.
 * A face code appears on the first row of a block and is inherited by the rows
 * below it, which is what real post-processor output does.
 */

/** The letter of a face; normally one of FACE_NAMES, but a file can hold any letter. */
export type Face = string;

export interface Point { x: number; y: number }

/** A line of the file: its index and its trimmed text. */
export interface Row { idx: number; text: string }

export interface Block { code: string; headerLine: number; rows: Row[] }

/** What a line is; `field` is its position in the ST header. */
export interface LineMeta {
  kind: "comment" | "block" | "data" | "other";
  code?: string;
  field?: number;
}

/** A data row split into numbers, see readRow. */
export interface DataRow { face: Face | null; nums: number[]; tags: (string | undefined)[] }

export interface HoleShape extends Point {
  diameter: number;
  depth: number;
  slotTravel: number;
  slotHeight: number;
  slotAngle: number;
  slotted: boolean;
  rectangular: boolean;
  totalLength: number;
  totalWidth: number;
  centerX: number;
  centerY: number;
}

export interface Hole extends HoleShape { id: number; face: Face; line: number; text: string }

export interface MarkingText extends Point { face: Face | null; angle: number; size: number; text: string }
export interface Marking extends MarkingText { id: number; face: Face; line: number }

export interface Contour { face: Face; kind: "AK" | "IK"; pts: Point[]; line: number }
export interface MarkPath { face: Face; kind: "PU" | "KO"; pts: Point[]; line: number }

export type ProfileCode = "I" | "L" | "U" | "B" | "RU" | "RO" | "M" | "C" | "T" | "SO";

export interface Header {
  order: string;
  drawing: string;
  phase: string;
  piece: string;
  grade: string;
  quantity: number;
  profile: string;
  profileCode: ProfileCode;
  length: number;
  height: number;
  width: number;
  flangeThk: number;
  webThk: number;
  radius: number;
  weightPerM: number;
  webStartCut: number;
  webEndCut: number;
  flangeStartCut: number;
  flangeEndCut: number;
}

/** Everything read from a part file. */
export interface PartModel {
  header: Header;
  holes: Hole[];
  contours: Contour[];
  markings: Marking[];
  paths: MarkPath[];
  blocks: Block[];
  lineMeta: (LineMeta | null)[];
  lines: string[];
  warnings: string[];
}

/** A cut at one end: degrees off square, and its x position. */
export interface EndCut { angle: number; at: number }
export interface EndCuts { start: EndCut; end: EndCut; fromHeader?: boolean }

export const BLOCK_CODES = [
  "ST", "BO", "AK", "IK", "SI", "SC", "PU", "KO",
  "KA", "UE", "VB", "BR", "TO", "EN",
];

/** The block each letter stands for when a plane number follows it, as in "B1". */
const PLANE_BLOCKS: Record<string, string> = { E: "E", B: "BO", S: "SI", A: "AK", I: "IK", P: "PU", K: "KO" };
const ST_FIELDS = 20;

/** Splits "B1" into { base: "BO", plane: 1 }; an ordinary code has plane null. */
export function splitCode(code: string): { base: string; plane: number | null } {
  const m = /^([EBSAIPK])(\d)$/.exec(code);
  return m ? { base: PLANE_BLOCKS[m[1]], plane: Number(m[2]) } : { base: code, plane: null };
}

/**
 * PR, IN and the numbered codes could just as well be a piece mark or a drawing
 * number. So they only count in the first column, where the standard puts a code,
 * and not among the fixed fields of the ST header.
 */
function opensBlock(raw: string, code: string, current: Block | null, idx: number) {
  if (BLOCK_CODES.includes(code)) return true;
  if (code !== "PR" && code !== "IN" && splitCode(code).plane == null) return false;
  if (/^\s/.test(raw)) return false;
  return !(current?.code === "ST" && idx - current.headerLine <= ST_FIELDS);
}

export const FACE_NAMES: Partial<Record<Face, string>> = {
  v: "Web front",
  h: "Web back",
  o: "Top flange",
  u: "Bottom flange",
};

export const BLOCK_HELP: Record<string, string> = {
  ST: "Part header - profile, dimensions, cut angles",
  BO: "Holes - round and slotted",
  AK: "Outer contour - the sawn outline of a face",
  IK: "Inner contour - cut-outs",
  SI: "Marking text",
  SC: "Cut",
  PU: "Powder marking",
  KO: "Punch marking",
  KA: "Bending",
  UE: "Camber",
  TO: "Length tolerance",
  VB: "Not part of the DSTV standard",
  BR: "Not part of the DSTV standard",
  PR: "Custom profile section",
  IN: "Information about the order",
  EN: "End of part",
};

/** Meaning of a block code, numbered ones included. */
export function blockHelp(code: string) {
  const { base, plane } = splitCode(code);
  if (plane == null) return BLOCK_HELP[code] || "";
  return base === "E" ? `Extra plane ${plane} - its origin and axes` : `${BLOCK_HELP[base]}, on extra plane ${plane}`;
}

export function toNum(token: string | null | undefined) {
  if (token == null) return 0;
  const m = String(token).replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
}

/**
 * Splits a data row of numbers. The standard lets a letter separate two values as
 * well as a space, so "v100.00u100.00s18.0" is face v, 100, 100 and 18.
 * `tags[i]` is the letter that follows number i, if there is one.
 */
export function readRow(text: string): DataRow {
  const tokens = [...(text.match(/[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)|[a-z]+/gi) || [])];
  const face = /^[a-z]$/i.test(tokens[0] || "") ? tokens.shift()!.toLowerCase() : null;
  const nums: number[] = [], tags: (string | undefined)[] = [];
  tokens.forEach((t) => {
    if (/\d/.test(t)) nums.push(Number(t.replace(",", ".")));
    else if (nums.length) tags[nums.length - 1] ??= t.toLowerCase();
  });
  return { face, nums, tags };
}

/**
 * The hole on a BO row, or null when the row has no diameter.
 *
 * A slot or rectangular hole is the outline around equal circles. x and y are the
 * centre of the first one, slotTravel the distance to the next along the angle and
 * slotHeight the distance at right angles to that (0 for a slot).
 */
export function readHole({ nums }: DataRow): HoleShape | null {
  const [x = 0, y = 0, diameter = 0, depth = 0, slotTravel = 0, slotHeight = 0, slotAngle = 0] = nums;
  if (!diameter) return null;
  const b = Math.max(0, slotTravel), h = Math.max(0, slotHeight);
  const a = (slotAngle * Math.PI) / 180;
  return {
    x, y, diameter, depth, slotTravel: b, slotHeight: h, slotAngle,
    slotted: b > 0 || h > 0,
    rectangular: b > 0 && h > 0,
    totalLength: b + diameter,
    totalWidth: h + diameter,
    centerX: x + (b * Math.cos(a) - h * Math.sin(a)) / 2,
    centerY: y + (b * Math.sin(a) + h * Math.cos(a)) / 2,
  };
}

/**
 * Row layout: [face] x y [extra...] angle height text
 * Post-processors differ in how many numeric fields sit between y and the
 * text (4 or 5 in practice), so read the numbers up front and take angle and
 * height from the end of that run. Coordinates may carry a reference suffix
 * such as "737.88u", which also separates values: "v1150.00u210.00".
 * Gives null for a row without a position or text.
 */
const NUM = /^-?\d+(?:[.,]\d+)?[a-z]?$/i;
const spaced = (text: string) => text
  .replace(/^([a-z])(?=-?\d)/i, "$1 ")
  .replace(/^((?:[a-z]\s+)?-?\d+(?:[.,]\d+)?[a-z])(?=-?\d)/i, "$1 ")
  // the height may run into the text through its r or z flag: "10rB-101"
  .replace(/^((?:[a-z]\s+)?(?:-?\d+(?:[.,]\d+)?[a-z]?\s+){3}\d+(?:[.,]\d+)?[rz])(?=\S)/i, "$1 ");

export function readMarking(row: string): MarkingText | null {
  const parts = spaced(row).split(/\s+/).filter(Boolean);
  const face = /^[a-z]$/i.test(parts[0]) ? parts.shift()!.toLowerCase() : null;
  let n = 0;
  while (n < parts.length && NUM.test(parts[n])) n++;
  // a purely numeric marking such as "101": the last number is the text
  if (n === parts.length && n > 2) n--;
  const nums = parts.slice(0, n).map(toNum);
  const text = parts.slice(n).join(" ");
  if (nums.length < 2 || !text) return null;
  return {
    face,
    x: nums[0],
    y: nums[1],
    angle: nums.length >= 4 ? nums[nums.length - 2] : 0,
    size: (nums.length >= 3 && nums[nums.length - 1] > 0) ? nums[nums.length - 1] : 10,
    text,
  };
}

const PROFILE_CODES: readonly ProfileCode[] = ["I", "L", "U", "B", "RU", "RO", "M", "C", "T", "SO"];

const isProfileCode = (code: string): code is ProfileCode => PROFILE_CODES.includes(code as ProfileCode);

function normalizeProfileCode(raw: string | undefined): ProfileCode {
  const code = String(raw || "I").toUpperCase();
  if (code === "H") return "I";
  return isProfileCode(code) ? code : "SO";
}

/**
 * ST fields are positional, so an empty field (no drawing number, say) has to
 * keep its place. Falls back to the non-empty lines for files with stray blank
 * lines in the header. Gives { idx, text } per field, idx being its line.
 */
function headerFields(st: Block, lines: string[]): Row[] {
  const compact = st.rows;
  if (!compact.length) return compact;
  const positional = lines
    .slice(st.headerLine + 1, st.rows[st.rows.length - 1].idx + 1)
    .map((l, i) => ({ idx: st.headerLine + 1 + i, text: l.trim() }))
    .filter((f) => !f.text.startsWith("**"));
  const known = (f: Row[]) => isProfileCode((f[7]?.text || "").toUpperCase());
  return known(positional) || !known(compact) ? positional : compact;
}

export function parseDSTV(text: string): PartModel {
  const lines = String(text).split(/\r?\n/);
  const blocks: Block[] = [];
  const lineMeta: (LineMeta | null)[] = new Array(lines.length).fill(null);
  const warnings: string[] = [];
  let arcWarned = false;
  let current: Block | null = null;

  for (const [idx, raw] of lines.entries()) {
    const t = raw.trim();
    if (!t) continue;
    if (t.startsWith("**")) {
      lineMeta[idx] = { kind: "comment" };
      continue;
    }
    const up = t.toUpperCase();
    if (opensBlock(raw, up, current, idx)) {
      current = { code: up, headerLine: idx, rows: [] };
      blocks.push(current);
      lineMeta[idx] = { kind: "block", code: up };
      continue;
    }
    if (current) {
      current.rows.push({ idx, text: t });
      lineMeta[idx] = { kind: "data", code: current.code };
    } else {
      lineMeta[idx] = { kind: "other" };
    }
  }

  /* --- ST: header --- */
  const st = blocks.find((b) => b.code === "ST");
  const fields = st ? headerFields(st, lines) : [];
  const h = fields.map((f) => f.text);
  const header: Header = {
    order: h[0] || "-",
    drawing: h[1] || "-",
    phase: h[2] || "-",
    piece: h[3] || "-",
    grade: h[4] || "-",
    quantity: toNum(h[5]) || 1,
    profile: h[6] || "UNKNOWN",
    profileCode: normalizeProfileCode(h[7]),
    length: toNum(h[8]),
    height: toNum(h[9]),
    width: toNum(h[10]),
    flangeThk: toNum(h[11]),
    webThk: toNum(h[12]),
    radius: toNum(h[13]),
    weightPerM: toNum(h[14]),
    webStartCut: toNum(h[16]),
    webEndCut: toNum(h[17]),
    flangeStartCut: toNum(h[18]),
    flangeEndCut: toNum(h[19]),
  };

  // which header field a line holds; an empty line can be a field too
  fields.forEach(({ idx }, i) => { lineMeta[idx] = { kind: "data", code: "ST", field: i }; });

  if (!st) warnings.push("No ST header block found - using fallback dimensions.");
  if (!header.length) { header.length = 2000; warnings.push("Length missing in ST header; defaulted to 2000 mm."); }
  if (!header.height) { header.height = 300; warnings.push("Profile height missing; defaulted to 300 mm."); }
  const code = header.profileCode;
  if (code === "B") {
    // sheets carry their thickness in the web field and have no flanges
    header.webThk = header.webThk || header.flangeThk || 10;
    header.width = 0;
    header.flangeThk = 0;
  } else if (code === "RO" || code === "RU") {
    header.width = header.height;
    header.webThk = header.webThk || header.flangeThk;
    if (code === "RO" && !header.webThk) warnings.push("Wall thickness missing; tube drawn solid.");
  } else {
    if (!header.width) {
      header.width = code === "M" ? header.height : 150;
      warnings.push(`Flange width missing; defaulted to ${header.width} mm.`);
    }
    // a file that gives one thickness means it for both (angles, tubes)
    const { flangeThk: tf, webThk: tw } = header;
    header.flangeThk = tf || tw || 10;
    header.webThk = tw || tf || 7;
  }
  if (code === "SO") warnings.push("Section shape is not known for this profile code - drawn as its bounding box.");
  if (code === "C") warnings.push("The ST header has no lip length for C profiles - lips are approximate.");

  /* --- BO: holes and slotted holes --- */
  const holes: Hole[] = [];
  blocks.filter((b) => b.code === "BO").forEach((b) => {
    let face = "v";
    b.rows.forEach((row) => {
      const r = readRow(row.text);
      if (r.face) face = r.face;
      const hole = readHole(r);
      if (hole) holes.push({ id: holes.length, face, ...hole, line: row.idx, text: row.text });
    });
  });

  /* --- AK / IK: contours --- */
  const contours: Contour[] = [];
  blocks.forEach((b) => {
    const kind = b.code;
    if (kind !== "AK" && kind !== "IK") return;
    let face = "v";
    const pts: Point[] = [];
    let hasArc = false;
    b.rows.forEach((row) => {
      const r = readRow(row.text);
      if (r.face) face = r.face;
      const [x = 0, y = 0, radius = 0] = r.nums;
      if (radius !== 0) hasArc = true;
      pts.push({ x, y });
    });
    if (pts.length >= 3) {
      const first = pts[0], last = pts[pts.length - 1];
      if (Math.abs(first.x - last.x) < 1e-6 && Math.abs(first.y - last.y) < 1e-6) pts.pop();
      contours.push({ face, kind, pts, line: b.headerLine });
      if (hasArc && !arcWarned) {
        warnings.push("Part contains arc radii - arcs are drawn as straight chords.");
        arcWarned = true;
      }
    }
  });

  /* --- SI: markings --- */
  const markings: Marking[] = [];
  blocks.filter((b) => b.code === "SI").forEach((b) => {
    let face = "v";
    b.rows.forEach((row) => {
      face = readRow(row.text).face || face;
      const marking = readMarking(row.text);
      if (marking) markings.push({ id: markings.length, ...marking, face, line: row.idx });
    });
  });

  /* --- PU / KO: powder and punch marks --- */
  const paths: MarkPath[] = [];
  blocks.forEach((b) => {
    const kind = b.code;
    if (kind !== "PU" && kind !== "KO") return;
    let face = "v";
    const pts: Point[] = [];
    b.rows.forEach((row) => {
      const r = readRow(row.text);
      if (r.face) face = r.face;
      if (r.nums.length < 2) return;
      const [x, y, radius = 0] = r.nums;
      pts.push({ x, y });
      if (radius !== 0 && !arcWarned) {
        warnings.push("Part contains arc radii - arcs are drawn as straight chords.");
        arcWarned = true;
      }
    });
    if (pts.length) paths.push({ face, kind, pts, line: b.headerLine });
  });

  return { header, holes, contours, markings, paths, blocks, lineMeta, lines, warnings };
}

/* ------------------------------------------------------------------ */
/*  Geometry helpers shared by the viewport and the sidebar            */
/* ------------------------------------------------------------------ */

export function polygonArea(pts: Point[]) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

export function rect(x0: number, y0: number, x1: number, y1: number): Point[] {
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

/**
 * Derive the saw angle at each end from the web outer contour, rather than
 * trusting the ST header. If the two disagree the geometry is what the saw cuts.
 * Returns degrees off square, and the x position of the cut.
 */
export function endCutAngles(webPts: Point[], length: number): EndCuts {
  const mid = length / 2;
  let start = { angle: 0, at: 0 };
  let end = { angle: 0, at: length };
  let bestS = 0, bestE = 0;
  for (let i = 0; i < webPts.length; i++) {
    const a = webPts[i], b = webPts[(i + 1) % webPts.length];
    const dy = b.y - a.y, dx = b.x - a.x;
    if (Math.abs(dy) < 1) continue; // horizontal run, not an end cut
    const span = Math.abs(dy);
    const angle = (Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI;
    const cx = (a.x + b.x) / 2;
    if (cx < mid && span > bestS) { bestS = span; start = { angle, at: cx }; }
    if (cx >= mid && span > bestE) { bestE = span; end = { angle, at: cx }; }
  }
  return { start, end };
}
