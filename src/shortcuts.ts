/**
 * Every shortcut and what it does, for the list in the icon bar - no React.
 *
 * `menu` is the accelerator in electron/main.ts, so it needs the desktop shell; `mac` is
 * given where macOS differs, and an item with only `mac` exists only there.
 * `input` is handled by the renderer and works in a browser too.
 */
interface Shortcut { menu?: string; mac?: string; input?: string; does: string }

export interface Platform { isDesktop: boolean; isMac: boolean }

const SHORTCUTS: { title: string; items: Shortcut[] }[] = [
  { title: "Parts", items: [
    { menu: "CmdOrCtrl+O", does: "Open parts" },
    { menu: "CmdOrCtrl+Shift+O", does: "Open a folder" },
    { menu: "Ctrl+Tab", does: "Next part" },
    { menu: "Ctrl+Shift+Tab", does: "Previous part" },
    { input: "↑ / ↓", does: "Step through the parts list, when it has focus" },
    { menu: "CmdOrCtrl+W", does: "Close this part" },
    { menu: "CmdOrCtrl+Shift+W", does: "Close all parts" },
    { menu: "CmdOrCtrl+E", does: "Export the view as PNG" },
  ] },
  { title: "Tabs and views", items: [
    { menu: "CmdOrCtrl+1", does: "Model tab" },
    { menu: "CmdOrCtrl+2", does: "Source tab" },
    { menu: "CmdOrCtrl+I", does: "Front left view" },
    { menu: "CmdOrCtrl+F", does: "Front view" },
    { menu: "CmdOrCtrl+R", does: "Right view" },
    { menu: "CmdOrCtrl+T", does: "Top view" },
  ] },
  { title: "Mouse in the model", items: [
    { input: "Drag", does: "Orbit" },
    { input: "Shift+Drag", does: "Pan, as does dragging with the right button" },
    { input: "Scroll", does: "Zoom" },
    { input: "Click", does: "Select a hole" },
  ] },
  { title: "Hole list, on its bottom edge", items: [
    { input: "Drag", does: "Change the height" },
    { input: "↑ / ↓", does: "Change the height, when it has focus" },
    { input: "Double-click", does: "Show all holes, or go back" },
  ] },
  { title: "Window", items: [
    { menu: "CmdOrCtrl+,", does: "Settings" },
    { menu: "F11", mac: "Ctrl+Cmd+F", does: "Full screen" },
    { menu: "CmdOrCtrl+M", does: "Minimise" },
    { mac: "Cmd+Alt+W", does: "Close the window" },
    { menu: "Ctrl+Shift+I", mac: "Cmd+Alt+I", does: "Developer tools" },
  ] },
];

const MAC_NAMES: Record<string, string> = { CmdOrCtrl: "⌘", Cmd: "⌘", Shift: "⇧", Alt: "⌥", Ctrl: "⌃" };

function keysOf({ menu, mac, input }: Shortcut, { isDesktop, isMac }: Platform) {
  const keys = input ?? (isDesktop ? (isMac && mac) || menu : undefined);
  return keys?.split("+").map((k) => (isMac ? MAC_NAMES[k] : k === "CmdOrCtrl" && "Ctrl") || k);
}

/** The shortcuts that work here, without empty groups. */
export function shortcutsFor(platform: Platform) {
  return SHORTCUTS.map(({ title, items }) => ({
    title,
    items: items.flatMap((it) => {
      const keys = keysOf(it, platform);
      return keys ? [{ keys, does: it.does }] : [];
    }),
  })).filter((g) => g.items.length);
}
