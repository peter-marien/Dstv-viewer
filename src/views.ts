/**
 * Preset camera directions. x runs from the start (left) to the end (right) of the
 * part and z points to the front; theta turns around the vertical, 0 being the front,
 * and phi is measured down from straight up. Top and bottom stay slightly tilted,
 * since the camera has no defined "up" when it looks exactly vertical.
 */
const CORNER = 0.72;
const ABOVE = 1.18;
const LEVEL = Math.PI / 2;
const TILT = 0.12;

export interface View { name: string; label: string; theta: number; phi: number }

/** The names are also used by the View menu in electron/main.ts. */
export const VIEWS: View[] = [
  { name: "front-left", label: "Front left", theta: -CORNER, phi: ABOVE },
  { name: "front-right", label: "Front right", theta: CORNER, phi: ABOVE },
  { name: "back-left", label: "Back left", theta: Math.PI + CORNER, phi: ABOVE },
  { name: "back-right", label: "Back right", theta: Math.PI - CORNER, phi: ABOVE },
  { name: "front", label: "Front", theta: 0, phi: LEVEL },
  { name: "back", label: "Back", theta: Math.PI, phi: LEVEL },
  { name: "left", label: "Left", theta: -Math.PI / 2, phi: LEVEL },
  { name: "right", label: "Right", theta: Math.PI / 2, phi: LEVEL },
  { name: "top", label: "Top", theta: 0, phi: TILT },
  { name: "bottom", label: "Bottom", theta: 0, phi: Math.PI - TILT },
];

export const DEFAULT_VIEW = "front-left";
