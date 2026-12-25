/** The user's settings, kept in a JSON file. No Electron in here. */

import fs from "node:fs";
import path from "node:path";
import type { Settings, ThemeSetting } from "./api.ts";

/** Also the values of Electron's nativeTheme.themeSource. */
export const THEMES: readonly ThemeSetting[] = ["system", "light", "dark"];

const isTheme = (value: unknown): value is ThemeSetting => THEMES.includes(value as ThemeSetting);

/** What the system draws around the page; a test checks these against src/theme.js. */
export const WINDOW_COLORS = {
  light: { background: "#E9EFF5", titleBar: "#F9FBFD", symbols: "#14273A" },
  dark: { background: "#0B1723", titleBar: "#122333", symbols: "#DDE8F2" },
};

/** `file` is where the settings are stored. */
export function createSettings(file: string) {
  const settings: Settings = { theme: "system" };
  try {
    const stored = JSON.parse(fs.readFileSync(file, "utf8"));
    if (isTheme(stored?.theme)) settings.theme = stored.theme;
  } catch { /* first run, or a damaged file: use the defaults */ }

  return {
    get: (): Settings => ({ ...settings }),
    /** Returns whether the theme is one we know. */
    setTheme: (theme: unknown) => {
      if (!isTheme(theme)) return false;
      settings.theme = theme;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(settings, null, 2));
      } catch (err) {
        console.error("Could not save the settings:", (err as Error).message);
      }
      return true;
    },
  };
}
