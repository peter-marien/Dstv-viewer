import React from "react";

/** One sidebar section; its heading folds it away. `extra` and `action` stay visible when folded. */
export default function PanelSection({ title, extra, action, grow, collapsed, onToggle, children }) {
  const className = collapsed ? "collapsed" : grow ? "grow" : undefined;
  return (
    <section className={className}>
      <h2>
        <button className="sectoggle" aria-expanded={!collapsed} onClick={onToggle}>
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
