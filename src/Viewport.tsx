import { useState, useEffect, useRef } from "react";
import type { MutableRefObject } from "react";
import * as THREE from "three";
import { rect } from "./dstv.ts";
import type { Contour, EndCut, Face, Hole, MarkPath, PartModel, Point } from "./dstv.ts";
import { sectionOf, headerCuts, plateOutline, platePlan, sawAngles } from "./section.ts";
import type { CutPlanes, Plate, Section, SectionPoint } from "./section.ts";
import { PALETTES } from "./theme.ts";
import type { Palette, Theme } from "./theme.ts";
import { VIEWS } from "./views.ts";

/* ------------------------------------------------------------------ */
/*  Shape helpers                                                      */
/* ------------------------------------------------------------------ */

function shapeFrom(pts: Point[], holes: Point[][] = []) {
  const s = new THREE.Shape();
  s.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i].x, pts[i].y);
  s.closePath();
  holes.forEach((hp) => {
    const p = new THREE.Path();
    p.moveTo(hp[0].x, hp[0].y);
    for (let i = 1; i < hp.length; i++) p.lineTo(hp[i].x, hp[i].y);
    p.closePath();
    s.holes.push(p);
  });
  return s;
}

/** The whole section swept along x, with both ends moved onto the cut planes. */
function sweptSection(section: Section, cuts: CutPlanes, length: number) {
  // rotateY turns shape x into -z and the extrusion depth into x
  const flat = (pts: SectionPoint[]) => pts.map((p) => ({ x: -p.z, y: p.y }));
  const geo = new THREE.ExtrudeGeometry(
    shapeFrom(flat(section.outer), section.inner ? [flat(section.inner)] : []),
    { depth: length, bevelEnabled: false }
  );
  geo.rotateY(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const cut = pos.getX(i) < length / 2 ? cuts.start : cuts.end;
    pos.setX(i, cut(pos.getY(i), pos.getZ(i)));
  }
  geo.translate(0, 0, -section.sizeZ / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Outline of a slot or rectangular hole centred on the origin, length along +X. */
function slotShape({ slotTravel, slotHeight, diameter }: Hole) {
  const r = diameter / 2, dx = slotTravel / 2, dy = slotHeight / 2;
  const quarter = Math.PI / 2;
  const s = new THREE.Shape();
  [[dx, -dy], [dx, dy], [-dx, dy], [-dx, -dy]].forEach(([x, y], i) => {
    s.absarc(x, y, r, (i - 1) * quarter, i * quarter, false);
  });
  s.closePath();
  return s;
}

function makeLabel(text: string, color: string, background: string, worldHeight: number) {
  const pad = 22, fontSize = 52;
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = `600 ${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;
  const w = Math.ceil(measure.measureText(text).width) + pad * 2;
  const hgt = fontSize + pad;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = hgt;
  const ctx = canvas.getContext("2d")!;
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, w, hgt);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, w - 3, hgt - 3);
  ctx.font = `600 ${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, pad, hgt / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.renderOrder = 999;
  sprite.scale.set((w / hgt) * worldHeight, worldHeight, 1);
  return sprite;
}

/**
 * Flat SI marking text lying on a face. The anchor (local 0,0) is the start
 * of the text baseline; letters are `size` tall along `up`, run along `right`,
 * and the front of the plane faces `normal`.
 */
function makeMarking(text: string, color: string, size: number) {
  const font = 96;
  const ctx0 = document.createElement("canvas").getContext("2d")!;
  const fontSpec = `600 ${font}px "IBM Plex Mono", ui-monospace, monospace`;
  ctx0.font = fontSpec;
  const cw = Math.ceil(ctx0.measureText(text).width) + 8;
  const ch = Math.ceil(font * 1.25);
  const baseline = Math.round(font * 0.98);

  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d")!;
  ctx.font = fontSpec;
  ctx.fillStyle = color;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, 4, baseline);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  // cap height of a monospace face is roughly 0.72 of the font size
  const scale = size / (font * 0.72);
  const w = cw * scale, h = ch * scale;
  const geo = new THREE.PlaneGeometry(w, h);
  geo.translate(w / 2 - 4 * scale, h / 2 - (ch - baseline) * scale, 0);
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Powder or punch marks as a flat strip along their points, in the x/y of the face.
 * Punch marks get a thinner strip with a dot on every point.
 */
function makePath({ kind, pts }: MarkPath, width: number, C: Palette) {
  const punch = kind === "KO";
  const half = (punch ? width / 2 : width) / 2;
  const shapes = pts.map((p) => {
    const dot = new THREE.Shape();
    dot.absarc(p.x, p.y, punch ? width * 1.5 : half, 0, Math.PI * 2, false);
    return dot;
  });
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) continue;
    const nx = (-(b.y - a.y) / len) * half, ny = ((b.x - a.x) / len) * half;
    shapes.push(shapeFrom([
      { x: a.x - nx, y: a.y - ny }, { x: b.x - nx, y: b.y - ny },
      { x: b.x + nx, y: b.y + ny }, { x: a.x + nx, y: a.y + ny },
    ]));
  }
  return new THREE.Mesh(new THREE.ShapeGeometry(shapes), new THREE.MeshBasicMaterial({
    color: punch ? C.dot : C.powder, side: THREE.DoubleSide,
    // drawn after the see-through steel, like the marking text
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  }));
}

function emptyGroup(group: THREE.Group) {
  while (group.children.length) {
    const c = group.children.pop()!;
    c.traverse((o) => {
      // meshes, lines and sprites have these; groups do not
      const { geometry, material } = o as Partial<THREE.Mesh>;
      geometry?.dispose();
      if (material) (Array.isArray(material) ? material : [material]).forEach((m) => m.dispose());
    });
  }
}

/* ------------------------------------------------------------------ */

/** The camera position around the part. */
export interface Orbit {
  theta: number;
  phi: number;
  radius: number;
  target: THREE.Vector3;
  /** The model and the preset view the camera was last set for. */
  fittedTo: PartModel | null;
  shownView: ViewRequest | null;
}

/** A preset view by name; a new object asks for it again. */
export interface ViewRequest { name: string; t: number }

export interface ViewportApi {
  /** The view as a PNG data URL. */
  snapshot: () => string;
  fit: () => void;
}

type HoleMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** What the effects below share, made once by the first one. */
interface Stage {
  scene: THREE.Scene;
  root: THREE.Group;
  steel: THREE.Group;
  orbit: Orbit;
  applyCamera: () => void;
  setLighting: (strength: number) => void;
  holeMeshes: HoleMesh[];
}

interface ViewportProps {
  model: PartModel | null;
  selected: number | null;
  hidden: ReadonlySet<number>;
  onSelect: (hole: number) => void;
  view: ViewRequest;
  showLabels: boolean;
  theme: Theme;
  orbitRef: MutableRefObject<Orbit | null>;
  onApi?: (api: ViewportApi) => void;
}

/**
 * `hidden` holds the source lines of the holes, markings, marks and contours to leave out.
 * `orbitRef` keeps the camera position while this component is not on screen.
 */
export default function Viewport({ model, selected, hidden, onSelect, view, showLabels, theme, orbitRef, onApi }: ViewportProps) {
  const C = PALETTES[theme];
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<Stage | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);

  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);

  /* --- scene setup, once --- */
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(38, 1, 1, 40000);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      // required so the PNG export can read the canvas back
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.cursor = "grab";
    renderer.domElement.style.touchAction = "none";

    const ambient = new THREE.AmbientLight(0xffffff);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff);
    key.position.set(1, 2, 1.4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x9fc4e8);
    fill.position.set(-1.2, -0.6, -1);
    scene.add(fill);

    const setLighting = (strength: number) => {
      ambient.intensity = 0.55 * strength;
      key.intensity = 0.8 * strength;
      fill.intensity = 0.45 * strength;
    };

    const root = new THREE.Group();
    const steel = new THREE.Group();
    scene.add(steel, root);

    const orbit: Orbit = orbitRef.current ??= {
      theta: -0.72, phi: 1.18, radius: 3000, target: new THREE.Vector3(), fittedTo: null, shownView: null,
    };
    const applyCamera = () => {
      const { theta, phi, radius, target } = orbit;
      camera.position.set(
        target.x + radius * Math.sin(phi) * Math.sin(theta),
        target.y + radius * Math.cos(phi),
        target.z + radius * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(target);
    };

    const stage: Stage = { scene, root, steel, orbit, applyCamera, setLighting, holeMeshes: [] };
    stateRef.current = stage;

    onApi?.({
      snapshot: () => {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL("image/png");
      },
      fit: () => { orbit.theta = -0.72; orbit.phi = 1.18; applyCamera(); },
    });

    /* --- interaction --- */
    let dragging: "pan" | "orbit" | null = null, lastX = 0, lastY = 0;
    const down = (e: PointerEvent) => {
      dragging = e.shiftKey || e.button === 2 ? "pan" : "orbit";
      lastX = e.clientX; lastY = e.clientY;
      renderer.domElement.style.cursor = "grabbing";
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      if (dragging === "orbit") {
        orbit.theta -= dx * 0.006;
        orbit.phi = Math.max(0.08, Math.min(Math.PI - 0.08, orbit.phi - dy * 0.006));
      } else {
        const s = orbit.radius * 0.0011;
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
        orbit.target.addScaledVector(right, -dx * s).addScaledVector(up, dy * s);
      }
      applyCamera();
    };
    const up = () => { dragging = null; renderer.domElement.style.cursor = "grab"; };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.radius = Math.max(120, Math.min(30000, orbit.radius * (1 + Math.sign(e.deltaY) * 0.12)));
      applyCamera();
    };
    const menu = (e: MouseEvent) => e.preventDefault();

    renderer.domElement.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    renderer.domElement.addEventListener("wheel", wheel, { passive: false });
    renderer.domElement.addEventListener("contextmenu", menu);

    /* --- picking --- */
    const raycaster = new THREE.Raycaster();
    const click = (e: MouseEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(stage.holeMeshes.filter((m) => m.visible), false);
      if (hits.length) onSelectRef.current(hits[0].object.userData.holeId);
    };
    renderer.domElement.addEventListener("click", click);

    /* --- resize + render loop --- */
    const resize = () => {
      const w = mount.clientWidth, hh = mount.clientHeight;
      if (!w || !hh) return;
      renderer.setSize(w, hh, false);
      camera.aspect = w / hh;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    resize();

    let raf = 0;
    const loop = () => { raf = requestAnimationFrame(loop); renderer.render(scene, camera); };
    loop();
    setReady(true);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      renderer.domElement.removeEventListener("wheel", wheel);
      renderer.domElement.removeEventListener("contextmenu", menu);
      renderer.domElement.removeEventListener("click", click);
      renderer.dispose();
      renderer.domElement.parentNode?.removeChild(renderer.domElement);
    };
  }, [onApi, orbitRef]);

  useEffect(() => {
    const s = stateRef.current;
    if (!ready || !s) return;
    s.scene.background = new THREE.Color(C.ink);
    s.setLighting(C.lighting);
  }, [ready, C]);

  /* --- (re)build the steel; hiding a contour changes its shape --- */
  const hiddenContours = (model?.contours || []).map((c) => c.line).filter((l) => hidden.has(l)).join();
  useEffect(() => {
    const s = stateRef.current;
    if (!ready || !s || !model) return;
    const { header, contours } = model;
    const { length: L } = header;
    const section = sectionOf(header);
    const cuts = headerCuts(header, section);
    const { sizeY: H, sizeZ: W } = section;
    const hiddenLines = new Set(hiddenContours.split(",").filter(Boolean).map(Number));

    emptyGroup(s.steel);

    const steelMat = new THREE.MeshStandardMaterial({
      color: C.steel, metalness: C.metalness, roughness: 0.45,
      transparent: true, opacity: 0.9,
    });
    const edgeMat = new THREE.LineBasicMaterial({ color: C.edge });

    const addSteel = (geo: THREE.BufferGeometry) => {
      s.steel.add(new THREE.Mesh(geo, steelMat));
      s.steel.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat));
    };

    const addPlate = ({ axis, from, to }: Omit<Plate, "faces">, outer: Point[], cutouts: Point[][]) => {
      // the rotation for o/u plates maps contour y to -z; mirror it first so
      // that contour y = 0 lies at the back, where hole positions start
      const map = (pts: Point[]) => axis === "z" ? pts : pts.map((p) => ({ x: p.x, y: W - p.y }));
      const geo = new THREE.ExtrudeGeometry(shapeFrom(map(outer), cutouts.map(map)), {
        depth: to - from, bevelEnabled: false, curveSegments: 24,
      });
      if (axis === "z") geo.translate(0, 0, from - W / 2);
      else { geo.rotateX(-Math.PI / 2); geo.translate(0, from, W / 2); }
      addSteel(geo);
    };

    if (!section.flat || !contours.length) {
      addSteel(sweptSection(section, cuts, L));
    } else {
      // contours describe the part face by face, so build it plate by plate
      const shown = (c: Contour) => !hiddenLines.has(c.line);
      const built = platePlan(contours, section)
        .filter(({ outer }) => !outer || shown(outer))
        .map(({ plate, outer, cutouts }) => ({
          plate, outline: outer?.pts || plateOutline(plate, section, cuts), cutouts,
        }));
      built.forEach(({ plate, outline, cutouts }) => {
        addPlate(plate, outline, cutouts.filter(shown).map((c) => c.pts));
      });
      // lips have no face of their own; they follow the free edge of the flange
      section.lips.forEach((lip) => {
        const flange = built.find(({ plate }) => plate.faces.includes(lip.along));
        const edge = (flange?.outline || []).filter((p) => Math.abs(p.y - W) < 1).map((p) => p.x);
        if (edge.length < 2) return;
        addPlate({ axis: "z", from: lip.from, to: lip.to },
          rect(Math.min(...edge), lip.y0, Math.max(...edge), lip.y1), []);
      });
    }

    s.steel.position.set(-L / 2, -H / 2, 0);
  }, [ready, model, hiddenContours, C]);

  /* --- (re)build everything around the steel --- */
  useEffect(() => {
    const s = stateRef.current;
    if (!ready || !s || !model) return;
    const { header, holes } = model;
    const { length: L } = header;
    const section = sectionOf(header);
    // extents of the section, which for a tee are not the header height and width
    const { sizeY: H, sizeZ: W } = section;
    const plateFor = (face: Face) => section.plates.find((p) => p.faces.includes(face));

    emptyGroup(s.root);
    s.holeMeshes = [];

    /* --- holes --- */
    // every hole has its own material, so that one can be highlighted on its own
    const holeMaterial = (color: string) => new THREE.MeshStandardMaterial({
      color, metalness: 0.2, roughness: 0.35,
      emissive: new THREE.Color(color).multiplyScalar(0.28),
    });

    holes.forEach((hole) => {
      const onWeb = hole.face === "v" || hole.face === "h";
      // a face without a wall of its own (the edge of a sheet) gets a short stub
      const wall = plateFor(hole.face) ||
        (hole.face === "o" ? { from: H - 10, to: H } : { from: 0, to: 10 });
      const mid = (wall.from + wall.to) / 2;
      const over = (wall.to - wall.from) * 1.6;
      let geo: THREE.BufferGeometry;

      if (hole.slotted) {
        geo = new THREE.ExtrudeGeometry(slotShape(hole), {
          depth: over, bevelEnabled: false, curveSegments: 24,
        });
        geo.translate(0, 0, -over / 2);
        // flange faces get mirrored by the -90 deg X rotation below, so flip the angle there
        geo.rotateZ(((onWeb ? 1 : -1) * hole.slotAngle * Math.PI) / 180);
      } else {
        geo = new THREE.CylinderGeometry(hole.diameter / 2, hole.diameter / 2, over, 28);
        geo.rotateX(Math.PI / 2);
      }

      if (!onWeb) geo.rotateX(-Math.PI / 2);

      // the geometry stays centred on the origin and the mesh carries the position,
      // so that the selection highlight scales the hole around its own centre
      const mesh: HoleMesh = new THREE.Mesh(geo, holeMaterial(hole.slotted ? C.mill : C.punch));
      if (onWeb) mesh.position.set(hole.centerX, hole.centerY, mid - W / 2);
      else mesh.position.set(hole.centerX, mid, hole.centerY - W / 2);
      mesh.userData.holeId = hole.id;
      mesh.userData.line = hole.line;
      mesh.renderOrder = 2;
      s.root.add(mesh);
      s.holeMeshes.push(mesh);
    });

    /* --- markings and marks, drawn on the outside of their face --- */
    const eps = 0.4;
    const surface = (face: Face, size: number) => {
      const far = face === "v" || face === "o";
      const wall = plateFor(face) || { from: 0, to: size };
      return far ? wall.to + eps : wall.from - eps;
    };
    const zv = surface("v", W) - W / 2, zh = surface("h", W) - W / 2;
    const yo = surface("o", H), yu = surface("u", H);
    /** How x and y of a face lie in space: a point, the y axis and the outside. */
    interface FaceFrame { at: (x: number, y: number) => THREE.Vector3; ey: THREE.Vector3; n: THREE.Vector3 }
    const faceFrame: Partial<Record<Face, FaceFrame>> = {
      v: { at: (x, y) => new THREE.Vector3(x, y, zv), ey: new THREE.Vector3(0, 1, 0), n: new THREE.Vector3(0, 0, 1) },
      h: { at: (x, y) => new THREE.Vector3(x, y, zh), ey: new THREE.Vector3(0, 1, 0), n: new THREE.Vector3(0, 0, -1) },
      o: { at: (x, y) => new THREE.Vector3(x, yo, y - W / 2), ey: new THREE.Vector3(0, 0, 1), n: new THREE.Vector3(0, 1, 0) },
      u: { at: (x, y) => new THREE.Vector3(x, yu, y - W / 2), ey: new THREE.Vector3(0, 0, 1), n: new THREE.Vector3(0, -1, 0) },
    };
    model.markings.forEach((m) => {
      const f = faceFrame[m.face];
      if (!f) return;
      const a = (m.angle * Math.PI) / 180;
      // baseline direction in the face's own x/y, then up chosen so the text
      // reads correctly when the face is looked at from outside the part
      const right = new THREE.Vector3(1, 0, 0).multiplyScalar(Math.cos(a))
        .add(f.ey.clone().multiplyScalar(Math.sin(a))).normalize();
      const up = new THREE.Vector3().crossVectors(f.n, right).normalize();
      const mesh = makeMarking(m.text, C.mark, m.size);
      mesh.userData.line = m.line;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.makeBasis(right, up, f.n).setPosition(f.at(m.x, m.y));
      mesh.renderOrder = 3;
      s.root.add(mesh);
    });

    const pathWidth = Math.min(5, Math.max(1.5, L * 0.0015));
    model.paths.forEach((p) => {
      const f = faceFrame[p.face];
      if (!f) return;
      const mesh = makePath(p, pathWidth, C);
      mesh.userData.line = p.line;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.makeBasis(new THREE.Vector3(1, 0, 0), f.ey, f.n).setPosition(f.at(0, 0));
      mesh.renderOrder = 3;
      s.root.add(mesh);
    });

    /* --- saw angle callouts and overall dimension --- */
    const labelSize = Math.max(H * 0.14, L * 0.018);
    if (showLabels) {
      const { web: webCuts, flange: flangeCuts } = sawAngles(model);
      const callout = (cut: EndCut, flangeCut: EndCut) => {
        const parts = [];
        if (cut.angle >= 0.05) parts.push(`web ${cut.angle.toFixed(1)} deg`);
        if (flangeCut.angle >= 0.05) parts.push(`flange ${flangeCut.angle.toFixed(1)} deg`);
        const square = parts.length === 0;
        const spr = makeLabel(square ? "90.0 deg square" : parts.join(" / "),
          square ? C.graph : C.chalk, C.ink, labelSize);
        spr.position.set(cut.at, H + labelSize * 1.6, 0);
        s.root.add(spr);
        const g = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(cut.at, H + labelSize * 0.9, 0),
          new THREE.Vector3(cut.at, H * 0.5, 0),
        ]);
        s.root.add(new THREE.Line(g, new THREE.LineBasicMaterial({
          color: C.chalk, transparent: true, opacity: 0.5,
        })));
      };
      callout(webCuts.start, flangeCuts.start);
      callout(webCuts.end, flangeCuts.end);

      const dim = makeLabel(`${L.toFixed(0)} mm`, C.graph, C.ink, labelSize * 0.9);
      dim.position.set(L / 2, -labelSize * 2.2, 0);
      s.root.add(dim);
      s.root.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, -labelSize * 1.1, 0),
          new THREE.Vector3(L, -labelSize * 1.1, 0),
        ]),
        new THREE.LineBasicMaterial({ color: C.graph, transparent: true, opacity: 0.6 })
      ));
    }

    /* --- blueprint grid --- */
    const step = 100;
    const gridSize = Math.ceil((L * 1.3) / step) * step;
    const grid = new THREE.GridHelper(gridSize, gridSize / step, C.gridAxis, C.grid);
    grid.position.set(L / 2, -H * 0.55, 0);
    grid.material.opacity = 0.5;
    grid.material.transparent = true;
    s.root.add(grid);

    s.root.position.set(-L / 2, -H / 2, 0);
    // only another part moves the camera, not another theme or the notes
    if (s.orbit.fittedTo !== model) {
      s.orbit.fittedTo = model;
      s.orbit.target.set(0, 0, 0);
      s.orbit.radius = Math.max(L, H, W) * 1.5;
    }
    s.applyCamera();
  }, [ready, model, showLabels, C]);

  /* --- hidden holes and markings, applied again whenever the part is rebuilt --- */
  useEffect(() => {
    const s = stateRef.current;
    if (!ready || !s) return;
    s.root.children.forEach((o) => {
      if (o.userData.line != null) o.visible = !hidden.has(o.userData.line);
    });
  }, [ready, model, showLabels, C, hidden]);

  /* --- preset views --- */
  useEffect(() => {
    const s = stateRef.current;
    if (!ready || !s || s.orbit.shownView === view) return;
    s.orbit.shownView = view;
    const p = VIEWS.find((v) => v.name === view.name);
    if (p) { s.orbit.theta = p.theta; s.orbit.phi = p.phi; s.applyCamera(); }
  }, [ready, view]);

  /* --- selection highlight, applied again whenever the part is rebuilt --- */
  useEffect(() => {
    const s = stateRef.current;
    if (!ready || !s) return;
    s.holeMeshes.forEach((m) => {
      const on = m.userData.holeId === selected;
      m.scale.setScalar(on ? 1.05 : 1);
      m.material.emissiveIntensity = on ? 2.4 : 1;
    });
  }, [ready, selected, model, showLabels, C]);

  return <div ref={mountRef} className="viewport" />;
}
