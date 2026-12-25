import React from "react";

const COLORS = {
  SI: "var(--mark)", AK: "var(--steel)", IK: "var(--steel)", PU: "var(--powder)", KO: "var(--dot)",
};

/** Shows or hides something in the model. */
export function EyeButton({ hidden, what, onClick }) {
  const label = `${hidden ? "Show" : "Hide"} ${what} in the model`;
  return (
    <button className={hidden ? "eye off" : "eye"} onClick={onClick} title={label} aria-label={label}>
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z" />
        <circle cx="10" cy="10" r="2.3" />
        {hidden && <path d="M4 17L16 3" />}
      </svg>
    </button>
  );
}

/** The items of one group. Holes can be selected; what is drawn can be hidden. */
export default function ItemList({ group, hidden, onHide, selected, onSelect }) {
  return group.items.map(({ line, label, detail, drawn, hole }) => {
    const off = hidden.has(line);
    const color = hole ? (hole.slotted ? "var(--mill)" : "var(--punch)") : drawn ? COLORS[group.id] : "var(--graph)";
    const text = (
      <>
        <span className={hole ? "swatch" : "swatch square"} style={{ background: color }} />
        <span className="hmain">{label}</span>
        <span className="hpos">{detail}</span>
      </>
    );
    const on = Boolean(hole) && hole.id === selected;
    return (
      <div key={line} className={`itemrow${on ? " on" : ""}${off ? " off" : ""}`} title={`line ${line + 1}`}>
        {hole
          ? <button className="itemtext" aria-pressed={on} onClick={() => onSelect(on ? null : hole.id)}>{text}</button>
          : <div className="itemtext">{text}</div>}
        {drawn && <EyeButton hidden={off} what={label} onClick={() => onHide([line], !off)} />}
      </div>
    );
  });
}
