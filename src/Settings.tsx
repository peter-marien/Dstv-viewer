import { PALETTES, THEMES } from "./theme.ts";
import type { Palette } from "./theme.ts";
import type { ThemeSetting } from "../electron/api.ts";
import type { Updates } from "./useUpdates.ts";

/** In minutes; electron/settings.ts accepts the same ones. */
const UPDATE_INTERVALS = [
  { value: 15, label: "Every 15 minutes" },
  { value: 30, label: "Every 30 minutes" },
  { value: 60, label: "Every hour" },
  { value: 240, label: "Every 4 hours" },
  { value: 1440, label: "Daily" },
  { value: 0, label: "Never, only when I ask" },
];

/** A small drawing of the app: header, sidebar and a beam. */
function Miniature({ colors: c }: { colors: Palette }) {
  return (
    <>
      <path d="M0 0h120v72H0z" fill={c.ink} />
      <path d="M0 0h120v13H0zM0 13h34v59H0z" fill={c.paper} />
      <path d="M0 13h120M34 13v59" stroke={c.rule} />
      <path d="M7 6.5h26" stroke={c.chalk} strokeWidth="3" />
      <path d="M7 24h20M7 32h14M7 40h17" stroke={c.graph} strokeWidth="2" />
      <path d="M46 33h62v20H46z" fill={c.steel} />
      <circle cx="57" cy="43" r="3.5" fill={c.punch} />
      <path d="M85 43h9" stroke={c.mill} strokeWidth="6" strokeLinecap="round" />
    </>
  );
}

function Preview({ id }: { id: ThemeSetting }) {
  return (
    <svg viewBox="0 0 120 72" aria-hidden="true">
      <Miniature colors={PALETTES[id === "dark" ? "dark" : "light"]} />
      {id === "system" && (
        <>
          <clipPath id="dark-half"><path d="M76 0h44v72H44z" /></clipPath>
          <g clipPath="url(#dark-half)"><Miniature colors={PALETTES.dark} /></g>
        </>
      )}
    </svg>
  );
}

/** What came of the last check, in words. */
function updateStatus({ phase, version }: Updates["state"]) {
  switch (phase) {
    case "checking": return "Checking…";
    case "current": return "You have the latest version.";
    case "downloading": return `Downloading version ${version}…`;
    case "ready": return `Version ${version} is ready. It is installed when you quit.`;
    case "failed": return "Could not check for updates. Are you online?";
    case "unpublished": return "No version has been published yet.";
    case "unsupported": return "This copy cannot update itself. Install the Windows app to get updates.";
    default: return "";
  }
}

function UpdateSettings({ updates }: { updates: Updates }) {
  const { state, interval, changeInterval, check } = updates;
  const busy = state.phase === "checking" || state.phase === "downloading";
  return (
    <fieldset>
      <legend>Updates</legend>
      <div className="updates">
        <label>
          Check for updates
          <select value={interval} disabled={!state.supported} onChange={(e) => changeInterval(Number(e.target.value))}>
            {UPDATE_INTERVALS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button className="ghost" disabled={busy} onClick={check}>Check now</button>
        <span role="status">{updateStatus(state)}</span>
      </div>
      <p className="note">
        {state.supported
          ? "The app also checks when it starts, unless this is set to never. New versions come from GitHub."
          : "Automatic checks only work in the installed Windows app."}
      </p>
    </fieldset>
  );
}

interface SettingsProps {
  theme: ThemeSetting;
  onTheme: (theme: ThemeSetting) => void;
  /** Not in a browser. */
  updates: Updates | null;
  onClose: () => void;
}

export default function Settings({ theme, onTheme, updates, onClose }: SettingsProps) {
  return (
    <div className="settings">
      <div className="settings-head">
        <h2>Settings</h2>
        <button className="ghost" onClick={onClose}>Done</button>
      </div>
      <fieldset>
        <legend>Appearance</legend>
        <div className="themes">
          {THEMES.map(({ id, label }) => (
            <label key={id} className="theme">
              <Preview id={id} />
              <span>
                <input type="radio" name="theme" value={id} checked={theme === id} onChange={() => onTheme(id)} />
                {label}
              </span>
            </label>
          ))}
        </div>
        <p className="note">System follows the light or dark setting of your computer. Exported images use the same colours as the model on screen.</p>
      </fieldset>
      {updates && <UpdateSettings updates={updates} />}
    </div>
  );
}
