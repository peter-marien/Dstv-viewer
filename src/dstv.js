/**
 * DSTV / NC1 parser.
 *
 * Block codes that matter here:
 *   ST  part header (profile, dimensions, header cut angles)
 *   BO  holes - round when the slot travel field is zero, slotted when it is not
 *   AK  outer contour of a face (this is where the real saw angles live)
 *   IK  inner contour - cut-outs
 *   SI  marking text
 *
 * Face codes: v = web front, h = web back, o = top flange, u = bottom flange.
 * A face code appears on the first row of a block and is inherited by the rows
 * below it, which is what real post-processor output does.
 */

export const BLOCK_CODES = [
  "ST", "BO", "AK", "IK", "SI", "SC", "PU", "KO",
  "KA", "UE", "VB", "BR", "TO", "EN",
];

export const FACE_NAMES = {
  v: "Web front",
  h: "Web back",
  o: "Top flange",
  u: "Bottom flange",
};

export const BLOCK_HELP = {
  ST: "Part header - profile, dimensions, cut angles",
  BO: "Holes - round and slotted",
  AK: "Outer contour - the sawn outline of a face",
  IK: "Inner contour - cut-outs",
  SI: "Marking text",
  SC: "Cut",
  PU: "Punch mark",
  KO: "Contour marking",
  EN: "End of part",
};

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

export function toNum(token) {
  if (token == null) return 0;
  const m = String(token).replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
}

/**
 * Splits a data row of numbers. The standard lets a letter separate two values as
 * well as a space, so "v100.00u100.00s18.0" is face v, 100, 100 and 18.
 * `tags[i]` is the letter that follows number i, if there is one.
 */
export function readRow(text) {
  const tokens = text.match(/[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)|[a-z]+/gi) || [];
  const face = /^[a-z]$/i.test(tokens[0] || "") ? tokens.shift().toLowerCase() : null;
  const nums = [], tags = [];
  tokens.forEach((t) => {
    if (/\d/.test(t)) nums.push(Number(t.replace(",", ".")));
    else if (nums.length) tags[nums.length - 1] ??= t.toLowerCase();
  });
  return { face, nums, tags };
}

const PROFILE_CODES = ["I", "L", "U", "B", "RU", "RO", "M", "C", "T", "SO"];

function normalizeProfileCode(raw) {
  const code = String(raw || "I").toUpperCase();
  if (code === "H") return "I";
  return PROFILE_CODES.includes(code) ? code : "SO";
}

/**
 * ST fields are positional, so an empty field (no drawing number, say) has to
 * keep its place. Falls back to the non-empty lines for files with stray blank
 * lines in the header. Gives { idx, text } per field, idx being its line.
 */
function headerFields(st, lines) {
  const compact = st.rows;
  if (!compact.length) return compact;
  const positional = lines
    .slice(st.headerLine + 1, st.rows[st.rows.length - 1].idx + 1)
    .map((l, i) => ({ idx: st.headerLine + 1 + i, text: l.trim() }))
    .filter((f) => !f.text.startsWith("**"));
  const known = (f) => PROFILE_CODES.includes((f[7]?.text || "").toUpperCase());
  return known(positional) || !known(compact) ? positional : compact;
}

export function parseDSTV(text) {
  const lines = String(text).split(/\r?\n/);
  const blocks = [];
  const lineMeta = new Array(lines.length).fill(null);
  const warnings = [];
  let arcWarned = false;
  let current = null;

  lines.forEach((raw, idx) => {
    const t = raw.trim();
    if (!t) return;
    if (t.startsWith("**")) {
      lineMeta[idx] = { kind: "comment" };
      return;
    }
    const up = t.toUpperCase();
    if (BLOCK_CODES.includes(up)) {
      current = { code: up, headerLine: idx, rows: [] };
      blocks.push(current);
      lineMeta[idx] = { kind: "block", code: up };
      return;
    }
    if (current) {
      current.rows.push({ idx, text: t });
      lineMeta[idx] = { kind: "data", code: current.code };
    } else {
      lineMeta[idx] = { kind: "other" };
    }
  });

  /* --- ST: header --- */
  const st = blocks.find((b) => b.code === "ST");
  const fields = st ? headerFields(st, lines) : [];
  const h = fields.map((f) => f.text);
  const header = {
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

  // the Source tab explains each header line; an empty field has a meaning too
  fields.forEach(({ idx }, i) => {
    const help = ST_HELP_BY_CODE[header.profileCode]?.[i] || ST_HELP[i];
    if (help) lineMeta[idx] = { kind: "data", code: "ST", help };
  });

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
  const holes = [];
  blocks.filter((b) => b.code === "BO").forEach((b) => {
    let face = "v";
    b.rows.forEach((row) => {
      const r = readRow(row.text);
      if (r.face) face = r.face;
      const [x = 0, y = 0, diameter = 0, depth = 0, slotTravel = 0, slotWidth = 0, slotAngle = 0] = r.nums;
      if (!diameter) return;
      const width = slotWidth > 0 ? slotWidth : diameter;
      const slotted = slotTravel > 0;
      holes.push({
        id: holes.length,
        face,
        x,
        y,
        diameter,
        depth,
        slotTravel,
        slotWidth: width,
        slotAngle,
        slotted,
        totalLength: slotted ? slotTravel + width : diameter,
        line: row.idx,
        text: row.text,
      });
    });
  });

  /* --- AK / IK: contours --- */
  const contours = [];
  blocks.filter((b) => b.code === "AK" || b.code === "IK").forEach((b) => {
    let face = "v";
    const pts = [];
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
      contours.push({ face, kind: b.code, pts, line: b.headerLine });
      if (hasArc && !arcWarned) {
        warnings.push("Contour contains arc radii - arcs are drawn as straight chords.");
        arcWarned = true;
      }
    }
  });

  /* --- SI: markings --- */
  // Row layout: [face] x y [extra...] angle height text
  // Post-processors differ in how many numeric fields sit between y and the
  // text (4 or 5 in practice), so read the numbers up front and take angle and
  // height from the end of that run. Coordinates may carry a reference suffix
  // such as "737.88u", which also separates values: "v1150.00u210.00".
  const markings = [];
  const NUM = /^-?\d+(?:[.,]\d+)?[a-z]?$/i;
  const spaced = (text) => text
    .replace(/^([a-z])(?=-?\d)/i, "$1 ")
    .replace(/^((?:[a-z]\s+)?-?\d+(?:[.,]\d+)?[a-z])(?=-?\d)/i, "$1 ")
    // the height may run into the text through its r or z flag: "10rB-101"
    .replace(/^((?:[a-z]\s+)?(?:-?\d+(?:[.,]\d+)?[a-z]?\s+){3}\d+(?:[.,]\d+)?[rz])(?=\S)/i, "$1 ");
  blocks.filter((b) => b.code === "SI").forEach((b) => {
    let face = "v";
    b.rows.forEach((row) => {
      const parts = spaced(row.text).split(/\s+/).filter(Boolean);
      let p = 0;
      if (/^[a-z]$/i.test(parts[0])) { face = parts[0].toLowerCase(); p = 1; }
      const rest = parts.slice(p);
      let n = 0;
      while (n < rest.length && NUM.test(rest[n])) n++;
      // a purely numeric marking such as "101": the last number is the text
      if (n === rest.length && n > 2) n--;
      const nums = rest.slice(0, n).map(toNum);
      const text = rest.slice(n).join(" ");
      if (nums.length < 2 || !text) return;
      markings.push({
        id: markings.length,
        face,
        x: nums[0],
        y: nums[1],
        angle: nums.length >= 4 ? nums[nums.length - 2] : 0,
        size: (nums.length >= 3 && nums[nums.length - 1] > 0) ? nums[nums.length - 1] : 10,
        text,
        line: row.idx,
      });
    });
  });

  return { header, holes, contours, markings, blocks, lineMeta, lines, warnings };
}

/* ------------------------------------------------------------------ */
/*  Geometry helpers shared by the viewport and the sidebar            */
/* ------------------------------------------------------------------ */

export function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

export function rect(x0, y0, x1, y1) {
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

/**
 * Derive the saw angle at each end from the web outer contour, rather than
 * trusting the ST header. If the two disagree the geometry is what the saw cuts.
 * Returns degrees off square, and the x position of the cut.
 */
export function endCutAngles(webPts, length) {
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

export const PALETTE = {
  ink: "#0B1723",
  paper: "#122333",
  rule: "#1E3549",
  chalk: "#DDE8F2",
  graph: "#7593B2",
  mill: "#F2A03D",   // slotted holes
  punch: "#E0524F",  // round holes
  steel: "#8FA6BC",  // beam body
  mark: "#7FE3C8",   // SI marking text
};
