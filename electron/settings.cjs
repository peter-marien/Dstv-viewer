"use strict";

/** The user's settings, kept in a JSON file. No Electron in here. */

const fs = require("node:fs");
const path = require("node:path");

/** Also the values of Electron's nativeTheme.themeSource. */
const THEMES = ["system", "light", "dark"];

/** What the system draws around the page; a test checks these against src/theme.js. */
const WINDOW_COLORS = {
  light: { background: "#E9EFF5", titleBar: "#F9FBFD", symbols: "#14273A" },
  dark: { background: "#0B1723", titleBar: "#122333", symbols: "#DDE8F2" },
};

/** @param {string} file where the settings are stored */
function createSettings(file) {
  const settings = { theme: "system" };
  try {
    const stored = JSON.parse(fs.readFileSync(file, "utf8"));
    if (THEMES.includes(stored?.theme)) settings.theme = stored.theme;
  } catch { /* first run, or a damaged file: use the defaults */ }

  return {
    get: () => ({ ...settings }),
    /** Returns whether the theme is one we know. */
    setTheme: (theme) => {
      if (!THEMES.includes(theme)) return false;
      settings.theme = theme;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(settings, null, 2));
      } catch (err) {
        console.error("Could not save the settings:", err.message);
      }
      return true;
    },
  };
}

module.exports = { createSettings, THEMES, WINDOW_COLORS };
