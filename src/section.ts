/**
 * Cross-sections per DSTV profile code, and the saw cuts at the part ends.
 * No React, no three.js.
 *
 * Everything is in the DSTV piece coordinate system: x along the part, y from
 * the bottom (u) to the top (o) face, z from the back (h) to the front (v).
 */

import { polygonArea, endCutAngles } from "./dstv.ts";
import type { Contour, EndCuts, Face, Header, PartModel, Point } from "./dstv.ts";

/** A point of the cross-section. */
export interface SectionPoint { z: number; y: number }

/** A flat wall, see sectionOf. */
export interface Plate { axis: "y" | "z"; from: number; to: number; faces: Face[] }

export interface Lip { along: Face; y0: number; y1: number; from: number; to: number }

export interface Section {
  sizeY: number;
  sizeZ: number;
  outer: SectionPoint[];
  inner: SectionPoint[] | null;
  plates: Plate[];
  lips: Lip[];
  flat: boolean;
}

/** Gives the x of a cut at a point (y, z) of the section. */
export type CutPlane = (y: number, z: number) => number;
export interface CutPlanes { start: CutPlane; end: CutPlane }

type Corner = [z: number, y: number, radius?: number];

/** Round the corners of a closed [z, y, radius?] polygon with square corners. */
function roundCorners(corners: Corner[]) {
  const out: SectionPoint[] = [];
  const n = corners.length;
  corners.forEach(([z, y, r], i) => {
    const p = corners[(i + n - 1) % n], q = corners[(i + 1) % n];
    const lp = Math.hypot(p[0] - z, p[1] - y), lq = Math.hypot(q[0] - z, q[1] - y);
    const rad = Math.min(r || 0, lp * 0.49, lq * 0.49);
    if (rad < 0.1) { out.push({ z, y }); return; }
    const a = [(p[0] - z) / lp, (p[1] - y) / lp], b = [(q[0] - z) / lq, (q[1] - y) / lq];
    const steps = 6;
    for (let k = 0; k <= steps; k++) {
      const t = (k / steps) * (Math.PI / 2);
      const ka = rad * (1 - Math.sin(t)), kb = rad * (1 - Math.cos(t));
      out.push({ z: z + a[0] * ka + b[0] * kb, y: y + a[1] * ka + b[1] * kb });
    }
  });
  return out;
}

function circle(diameter: number, r: number): SectionPoint[] {
  return Array.from({ length: 64 }, (_, i) => {
    const t = (i / 64) * Math.PI * 2;
    return { z: diameter / 2 + r * Math.cos(t), y: diameter / 2 + r * Math.sin(t) };
  });
}

/**
 * Cross-section of the part.
 *
 *   sizeY, sizeZ  bounding box
 *   outer, inner  outline as { z, y } points (inner: hollow sections only)
 *   plates        the flat walls. `axis` is the direction of the thickness and
 *                 `from`..`to` its range: a "z" plate is seen in v/h and has
 *                 contour y along y, a "y" plate is seen in o/u and has contour
 *                 y along z. `faces` lists the face codes that address it.
 *   lips          C profiles: the folded edges, which have no face code
 *   flat          false when face contours cannot describe the part
 */
export function sectionOf(header: Header): Section {
  const { profileCode: code, height: H, width: W, flangeThk: tf, webThk: tw, radius: r } = header;
  const web = (from: number, to: number, faces = ["v", "h"]): Plate => ({ axis: "z", from, to, faces });
  const flange = (from: number, to: number, faces: Face[]): Plate => ({ axis: "y", from, to, faces });
  const top = flange(H - tf, H, ["o"]), bottom = flange(0, tf, ["u"]);
  const make = (corners: Corner[], plates: Plate[], extra?: Partial<Section>): Section => ({
    sizeY: H, sizeZ: W, outer: roundCorners(corners), inner: null, plates, lips: [], flat: true, ...extra,
  });

  switch (code) {
    case "U":
      // web at the back, flanges pointing to the front
      return make(
        [[0, 0], [W, 0], [W, tf], [tw, tf, r], [tw, H - tf, r], [W, H - tf], [W, H], [0, H]],
        [web(0, tw), top, bottom]);

    case "C": {
      const lip = Math.max(tf * 2, Math.min(W, H) / 4); // not in the ST header
      return make([
        [0, 0], [W, 0], [W, lip], [W - tw, lip], [W - tw, tf], [tw, tf],
        [tw, H - tf], [W - tw, H - tf], [W - tw, H - lip], [W, H - lip], [W, H], [0, H],
      ], [web(0, tw), top, bottom], {
        lips: [
          { along: "u", y0: 0, y1: lip, from: W - tw, to: W },
          { along: "o", y0: H - lip, y1: H, from: W - tw, to: W },
        ],
      });
    }

    case "L":
      // one leg at the back, the other along the bottom
      return make([[0, 0], [W, 0], [W, tf], [tw, tf, r], [tw, H], [0, H]],
        [web(0, tw), flange(0, tf, ["u", "o"])]);

    case "T": {
      // a tee lies on its flange, with the stem pointing to the front
      const a = (W - tw) / 2, b = (W + tw) / 2;
      return make([[0, 0], [tf, 0], [tf, a, r], [H, a], [H, b], [tf, b, r], [tf, W], [0, W]],
        [web(0, tf), flange(a, b, ["u", "o"])], { sizeY: W, sizeZ: H });
    }

    case "M": {
      const ri = Math.max(0, r - tw);
      return make([[0, 0, r], [W, 0, r], [W, H, r], [0, H, r]],
        [web(W - tw, W, ["v"]), web(0, tw, ["h"]), top, bottom], {
          inner: roundCorners([
            [tw, tf, ri], [W - tw, tf, ri], [W - tw, H - tf, ri], [tw, H - tf, ri],
          ]),
        });
    }

    case "RO":
    case "RU": {
      const hollow = code === "RO" && tw > 0 && tw < H / 2;
      const t = hollow ? tw : H / 10;
      return make([], [web(H - t, H, ["v"]), web(0, t, ["h"]), flange(H - t, H, ["o"]), flange(0, t, ["u"])], {
        sizeZ: H,
        outer: circle(H, H / 2),
        inner: hollow ? circle(H, H / 2 - tw) : null,
        flat: false,
      });
    }

    case "B":
      return make([[0, 0], [tw, 0], [tw, H], [0, H]], [web(0, tw)], { sizeZ: tw });

    case "SO":
      return make([[0, 0], [W, 0], [W, H], [0, H]],
        [web(W - tw, W, ["v"]), web(0, tw, ["h"]), top, bottom], { flat: false });

    default: {
      const a = (W - tw) / 2, b = (W + tw) / 2;
      return make([
        [0, 0], [W, 0], [W, tf], [b, tf, r], [b, H - tf, r], [W, H - tf],
        [W, H], [0, H], [0, H - tf], [a, H - tf, r], [a, tf, r], [0, tf],
      ], [web(a, b), top, bottom]);
    }
  }
}

/**
 * End planes described by the ST header saw angles, as functions giving the x
 * of the cut at a point (y, z) of the section.
 *
 * Angles are positive counter-clockwise, the web angle in the front view and
 * the flange angle in the bottom view. So a positive start angle shortens the
 * part at y = 0 / z = 0, while at the end a negative angle does. x = 0 and
 * x = length stay at the outermost points of the part.
 */
export function headerCuts(header: Header, section: Section): CutPlanes {
  const tan = (deg: number) => (Math.abs(deg) >= 89 ? 0 : Math.tan((deg * Math.PI) / 180));
  const setback = (webDeg: number, flangeDeg: number): CutPlane => {
    const raw: CutPlane = (y, z) => -tan(webDeg) * y - tan(flangeDeg) * z;
    const min = Math.min(...section.outer.map((p) => raw(p.y, p.z)));
    return (y, z) => raw(y, z) - min;
  };
  const s = setback(header.webStartCut, header.flangeStartCut);
  const e = setback(-header.webEndCut, -header.flangeEndCut);
  return { start: s, end: (y, z) => header.length - e(y, z) };
}

/** Outline of one plate of the section, cut by the header saw angles. */
export function plateOutline(plate: Plate, section: Section, cuts: CutPlanes): Point[] {
  const mid = (plate.from + plate.to) / 2;
  const size = plate.axis === "z" ? section.sizeY : section.sizeZ;
  const at = (fn: CutPlane, v: number) => (plate.axis === "z" ? fn(v, mid) : fn(mid, v));
  return [
    { x: at(cuts.start, 0), y: 0 }, { x: at(cuts.end, 0), y: 0 },
    { x: at(cuts.end, size), y: size }, { x: at(cuts.start, size), y: size },
  ];
}

/** Outer contour (largest AK) of the first of `faces` that has one. */
export function outerContour(contours: Contour[], faces: Face[]) {
  for (const face of faces) {
    const list = contours.filter((c) => c.face === face && c.kind === "AK");
    if (list.length) return list.reduce((a, b) => (polygonArea(b.pts) > polygonArea(a.pts) ? b : a));
  }
  return null;
}

/** The contours each plate is built from: `{ plate, outer, cutouts }`, outer null without an AK. */
export function platePlan(contours: Contour[], section: Section) {
  return section.plates.map((plate) => {
    const outer = outerContour(contours, plate.faces);
    const cutouts = contours.filter((c) =>
      (c.kind === "IK" ? plate.faces.includes(c.face) : c !== outer && c.face === outer?.face));
    return { plate, outer, cutouts };
  });
}

/** Web and flange saw angles: off the AK contours, else from the ST header. */
export function sawAngles({ header, contours }: Pick<PartModel, "header" | "contours">) {
  const section = sectionOf(header);
  const cuts = headerCuts(header, section);
  const measure = (faces: Face[], startDeg: number, endDeg: number): EndCuts => {
    const ak = section.flat ? outerContour(contours, faces) : null;
    if (ak) return endCutAngles(ak.pts, header.length);
    const y = section.sizeY / 2, z = section.sizeZ / 2;
    return {
      start: { angle: Math.abs(startDeg), at: cuts.start(y, z) },
      end: { angle: Math.abs(endDeg), at: cuts.end(y, z) },
      fromHeader: true,
    };
  };
  return {
    web: measure(["v", "h"], header.webStartCut, header.webEndCut),
    flange: measure(["u", "o"], header.flangeStartCut, header.flangeEndCut),
  };
}
