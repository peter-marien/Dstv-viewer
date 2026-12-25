import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { resolveTheme, THEMES } from "./theme.js";

const STORAGE_KEY = "theme";
const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

/** The setting of a browser; the desktop shell keeps its own. */
function storedTheme() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return THEMES.some((t) => t.id === stored) ? stored : "system";
  } catch {
    return "system";
  }
}

/**
 * The appearance setting ("light", "dark" or "system"), what it comes down to now
 * ("light" or "dark"), and a function to change it.
 */
export function useTheme(shell) {
  // until the shell answers, "system" is right: it makes the page's
  // prefers-color-scheme follow the setting
  const [setting, setSetting] = useState(() => (shell ? "system" : storedTheme()));
  const [isDark, setIsDark] = useState(systemDark.matches);

  useEffect(() => {
    const onChange = (e) => setIsDark(e.matches);
    systemDark.addEventListener("change", onChange);
    return () => systemDark.removeEventListener("change", onChange);
  }, []);

  useEffect(() => { shell?.getSettings().then((s) => setSetting(s.theme)); }, [shell]);

  // index.css picks its colours by this
  useLayoutEffect(() => { document.documentElement.dataset.theme = setting; }, [setting]);

  const change = useCallback((next) => {
    setSetting(next);
    if (shell) shell.setTheme(next);
    else try { localStorage.setItem(STORAGE_KEY, next); } catch { /* storage denied */ }
  }, [shell]);

  return { setting, theme: resolveTheme(setting, isDark), change };
}
