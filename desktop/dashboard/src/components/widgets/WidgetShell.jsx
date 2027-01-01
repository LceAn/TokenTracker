import React, { useRef } from "react";
import { ArrowUpRight, ChevronDown, ChevronUp, CircleAlert, GripHorizontal, LockKeyhole, PanelsTopLeft, RefreshCw, Settings2, X } from "lucide-react";
import { copy } from "../../lib/copy";
import { WIDGET_VIEWS } from "./widget-data.js";
import { widgetPeriodText } from "./WidgetFace.jsx";

function Action({ label, icon: Icon, onClick, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} {...props}>
      <Icon size={14} aria-hidden />
    </button>
  );
}

export function WidgetShell({
  options, light, onSend, expanded, toggle, picking, onPick, stale, saveFailed, children,
}) {
  const drag = useRef(null);
  const { locked, view, surface, size } = options;
  const quota = view === "quota";
  const title = copy(WIDGET_VIEWS[view]);
  const period = widgetPeriodText(options);
  const warning = saveFailed ? copy("widgets.win.save_failed") : stale ? copy("quota.stale") : null;
  const expandText = copy(expanded ? "quota.collapse" : quota ? "quota.expand" : "widgets.win.expand");
  const Body = expanded || !onSend ? "div" : "button";
  const dragText = copy(locked ? "widgets.win.locked" : "quota.drag");
  return (
    <div className="tt-wf" data-light={light} data-size={size} data-surface={surface} data-expanded={!!expanded}>
      <div className="tt-wf-bar">
        {warning && (
          <span role="status" className="tt-wf-stale" aria-label={warning} title={warning}><CircleAlert size={13} aria-hidden /></span>
        )}
        <span className="tt-wf-heading">
          <span title={title}>{title}</span>
          {period && <small>{period}</small>}
        </span>
        {onSend ? (
          <>
            <Action label={dragText} icon={locked ? LockKeyhole : GripHorizontal}
              className="tt-wf-drag" disabled={locked} tabIndex={-1}
              onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY }; }}
              onPointerMove={e => {
                if (drag.current && e.buttons === 1 && Math.hypot(e.clientX - drag.current.x, e.clientY - drag.current.y) > 4) {
                  drag.current = null;
                  onSend("quota:drag");
                }
              }}
              onPointerUp={() => { drag.current = null; }}
              onPointerCancel={() => { drag.current = null; }}
            />
            {expanded && quota && <Action label={copy("quota.choose")} icon={Settings2} onClick={onPick} aria-pressed={picking} />}
            <Action label={copy("widgets.win.next")} onClick={() => onSend("quota:next")} icon={PanelsTopLeft} />
            <Action label={expandText} icon={expanded ? ChevronUp : ChevronDown} aria-expanded={!!expanded} onClick={toggle} />
            <Action label={copy("quota.close")} title={copy("quota.close_hint")} icon={X} onClick={() => onSend("quota:close")} />
          </>
        ) : (
          <span className="tt-wf-preview-actions" aria-hidden>
            {locked ? <LockKeyhole size={13} /> : <GripHorizontal size={14} />}
            <PanelsTopLeft size={14} /><ChevronDown size={14} /><X size={14} />
          </span>
        )}
      </div>
      <Body className="tt-wf-body" onClick={Body === "button" ? toggle : undefined}
        aria-label={Body === "button" ? expandText : undefined}>
        {children}
      </Body>
      {expanded && (
        <div className="tt-wf-foot">
          <span>{warning || (quota ? copy(picking ? "quota.pick_two" : "quota.remaining") : title)}</span>
          <Action label={copy("usage.button.refresh")} icon={RefreshCw} onClick={() => onSend("quota:refresh")} />
          <Action label={copy("quota.dashboard")} icon={ArrowUpRight} onClick={() => onSend("quota:dashboard")} />
        </div>
      )}
    </div>
  );
}
