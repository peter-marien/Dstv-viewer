/** The appearance setting and the colours of the 3D view - no React. */

import type { ThemeSetting } from "../electron/api.ts";

/** What a setting comes down to. */
export type Theme = "light" | "dark";

export interface Palette {
  ink: string;
  paper: string;
  rule: string;
  chalk: string;
  graph: string;
  mill: string;
  punch: string;
  steel: string;
  mark: string;
  powder: string;
  dot: string;
  metalness: number;
  lighting: number;
  edge: string;
  gridAxis: string;
  grid: string;
}

export const THEMES: { id: ThemeSetting; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

/**
 * three.js cannot read the stylesheet, so its colours are here. Those that are also
 * variables in index.css must be the same there; a test checks it.
 */
export const PALETTES: Record<Theme, Palette> = {
  light: {
    ink: "#E9EFF5",
    paper: "#F9FBFD",
    rule: "#C3D0DC",
    chalk: "#14273A",
    graph: "#4C6680",
    mill: "#A65A00",     // slotted holes
    punch: "#C23330",    // round holes
    steel: "#A3B7CA",    // beam body
    mark: "#00604C",     // SI marking text
    powder: "#1450B8",   // PU powder marks
    dot: "#A81B6C",      // KO punch marks
    // bright steel, so that the dark marks on it stay readable
    metalness: 0.1,
    lighting: 2.3,       // strength of the lamps
    edge: "#4A6782",
    gridAxis: "#9DB1C4",
    grid: "#C3D0DC",
  },
  dark: {
    ink: "#0B1723",
    paper: "#122333",
    rule: "#1E3549",
    chalk: "#DDE8F2",
    graph: "#7593B2",
    mill: "#F2A03D",
    punch: "#E0524F",
    steel: "#8FA6BC",
    mark: "#7FE3C8",
    powder: "#7DB8FF",
    dot: "#F59AC8",
    metalness: 0.55,
    lighting: 1,
    edge: "#2C4F6E",
    gridAxis: "#2A4A68",
    grid: "#1A3149",
  },
};

/** The palette a setting comes down to: "light" or "dark". */
export function resolveTheme(setting: ThemeSetting, systemIsDark: boolean): Theme {
  if (setting === "light" || setting === "dark") return setting;
  return systemIsDark ? "dark" : "light";
}
