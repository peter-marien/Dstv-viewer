import { useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";

const MIN_HEIGHT = 120;

interface ResizeHandleProps {
  title: string;
  height: number | null;
  /** null goes back to filling the room that is left. */
  onResize: (height: number | null) => void;
}

/**
 * Bottom edge of a section whose list scrolls: drag it, or use the arrow keys, to
 * change the height. Double-click shows the whole list, and once more goes back.
 */
function ResizeHandle({ title, height, onResize }: ResizeHandleProps) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; now: number; full: number } | null>(null);

  const measure = () => {
    const section = ref.current!.parentElement!;
    const list = section.querySelector(".itemlist")!;
    const now = section.offsetHeight;
    // no higher than the list needs
    return { now, full: now + list.scrollHeight - list.clientHeight };
  };
  const resize = (to: number, full: number) => onResize(Math.round(Math.min(full, Math.max(MIN_HEIGHT, to))));

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const { now, full } = measure();
    resize(now + (e.key === "ArrowDown" ? 40 : -40), full);
  };

  return (
    <div ref={ref} className="resize" role="separator" aria-orientation="horizontal" tabIndex={0}
      aria-label={`Height of ${title}`} aria-valuenow={height ?? undefined}
      title="Drag to change the height, double-click to show all"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { y: e.clientY, ...measure() };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d && e.clientY !== d.y) resize(d.now + e.clientY - d.y, d.full);
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onDoubleClick={() => {
        const { now, full } = measure();
        onResize(full > now ? full : null);
      }}
      onKeyDown={onKeyDown} />
  );
}

/** `height` and `onResize` are only for a `grow` section. */
interface PanelSectionProps extends Partial<ResizeHandleProps> {
  title: string;
  source: string;
  extra?: ReactNode;
  action?: ReactNode;
  grow?: boolean;
  collapsed: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** One sidebar section; its heading folds it away. `extra` and `action` stay visible when folded.
 *  `source` is the tooltip of the heading: the blocks the section comes from.
 *  A `grow` section fills the room that is left, until the user gives it a `height`. */
export default function PanelSection({ title, source, extra, action, grow, height, onResize, collapsed, onToggle, children }: PanelSectionProps) {
  const sized = grow && !collapsed && height != null;
  const className = collapsed ? "collapsed" : sized ? "grow sized" : grow ? "grow" : undefined;
  return (
    <section className={className} style={sized ? { maxHeight: height } : undefined}>
      <h2>
        <button className="sectoggle" title={source} aria-expanded={!collapsed} onClick={onToggle}>
          <span className="chevron" aria-hidden="true" />
          {title}
          {extra}
        </button>
        {action}
      </h2>
      {!collapsed && children}
      {grow && !collapsed && onResize && <ResizeHandle title={title} height={height ?? null} onResize={onResize} />}
    </section>
  );
}
