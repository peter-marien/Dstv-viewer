import React from "react";

/** One sidebar section; its heading folds it away. `extra` and `action` stay visible when folded.
 *  `source` is the tooltip of the heading: the blocks the section comes from. */
export default function PanelSection({ title, source, extra, action, grow, collapsed, onToggle, children }) {
  const className = collapsed ? "collapsed" : grow ? "grow" : undefined;
  return (
    <section className={className}>
      <h2>
        <button className="sectoggle" title={source} aria-expanded={!collapsed} onClick={onToggle}>
          <span className="chevron" aria-hidden="true" />
          {title}
          {extra}
        </button>
        {action}
      </h2>
      {!collapsed && children}
    </section>
  );
}
