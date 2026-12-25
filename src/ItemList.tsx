import EyeButton from "./EyeButton.tsx";
import type { ItemGroup } from "./items.ts";

const COLORS: Record<string, string> = {
  SI: "var(--mark)", AK: "var(--steel)", IK: "var(--steel)", PU: "var(--powder)", KO: "var(--dot)",
};

interface ItemListProps {
  group: ItemGroup;
  hidden: ReadonlySet<number>;
  onHide: (lines: number[], hide: boolean) => void;
  selected: number | null;
  onSelect: (hole: number | null) => void;
}

/** The items of one group. Holes can be selected; what is drawn can be hidden. */
export default function ItemList({ group, hidden, onHide, selected, onSelect }: ItemListProps) {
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
    const on = hole != null && hole.id === selected;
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
