import React, { useEffect, useRef, useState } from "react";
import { Bot, Cat, ChevronDown, PawPrint, Zap } from "lucide-react";
import { BAR_DIVIDERS, BAR_ICONS, BAR_LAYOUTS, BAR_METRICS, BAR_SHAPES, SHORTCUTS, SKINS } from "../../lib/theme/chrome";
import { copy } from "../../lib/copy";
import { PackCompanion } from "./PortableParts.jsx";
import "./instruments.css";

const examples = {
  todayTokens:"126K", todayCost:"$3.42", last7dTokens:"1.2M", totalTokens:"12.8M", totalCost:"$94.50",
  claude5h:"Cl 72%", claude7d:"Cl 48%", codex5h:"Cx 64%", codex7d:"Cx 85%",
};
const metrics = {
  clock:"studio.clock", date:"studio.date", todayTokens:"menubar.metric.today_tokens",
  todayCost:"menubar.metric.today_cost", last7dTokens:"menubar.metric.last_7d_tokens",
  totalTokens:"menubar.metric.total_tokens", totalCost:"menubar.metric.total_cost",
  claude5h:"menubar.metric.claude_5h", claude7d:"menubar.metric.claude_7d",
  codex5h:"menubar.metric.codex_5h", codex7d:"menubar.metric.codex_7d", none:"menubar.metric.none",
};
const two = value => String(value).padStart(2,"0");
const icons = {static:Zap, bot:Bot, pet:PawPrint, cat:Cat};
const shortcutName = key => copy(`studio.to.${key}`);
function reading(key, now) {
  if (key === "clock") return now ? two(now.getHours()) + ":" + two(now.getMinutes()) : "09:41";
  if (key === "date") return now ? two(now.getMonth()+1) + "/" + two(now.getDate()) : "01/08";
  return examples[key];
}

export function MenuStrip({ bar, pet, now, dropdown }) {
  const Icon = icons[bar.icon];
  const values = bar.items.filter(key => key !== "none");
  const liveSample = now && values.some(key => Boolean(examples[key]));
  const style = { "--bar-accent":bar.accent === "auto" ? "var(--instrument-accent)" : bar.accent };
  return (
    <span className="tt-menu-strip" data-skin={bar.skin} data-shape={bar.shape} data-layout={bar.layout}
      data-divider={bar.divider} style={style}>
      {Icon && <span className="tt-menu-icon" aria-hidden>
        {bar.icon === "pet" && pet?.sprite ? <PackCompanion pet={pet} size={19} /> : <Icon size={16} strokeWidth={2.3} />}
      </span>}
      {Boolean(values.length) && (
        <span className="tt-menu-values">
          {values.map(key => (
            <span key={key} title={copy(metrics[key])}>{reading(key,now)}</span>
          ))}
        </span>
      )}
      {liveSample && <span className="tt-menu-demo">{copy("studio.sample")}</span>}
      {dropdown && <ChevronDown size={13} aria-hidden />}
    </span>
  );
}

export function ShortcutPreview({ bar }) {
  return (
    <span className="tt-shortcut-preview" data-skin={bar.skin}>
      {bar.shortcuts.map(key => <span key={key}>{shortcutName(key)}</span>)}
    </span>
  );
}

export function PinnedBar({ bar, pet }) {
  const [open,setOpen] = useState(false);
  const [now,setNow] = useState(() => new Date());
  const holder = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    let timeout;
    function update() {
      window.clearTimeout(timeout);
      const date = new Date();
      setNow(date);
      timeout = window.setTimeout(update, 60020 - date.getTime() % 60000);
    }
    update();
    document.addEventListener("visibilitychange",update);
    return () => { document.removeEventListener("visibilitychange",update); window.clearTimeout(timeout); };
  },[]);
  useEffect(() => {
    if (!open) return;
    const close = event => { if (!holder.current?.contains(event.target)) setOpen(false); };
    const escape = event => {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown",close);
      document.removeEventListener("focusin",close);
      document.removeEventListener("keydown",escape);
    };
  },[open]);
  return (
    <div className="tt-pinned-bar" data-skin={bar.skin} ref={holder}>
      <button ref={trigger} type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="sr-only">{copy("studio.shortcuts")}</span>
        <MenuStrip bar={bar} pet={pet} now={now} dropdown />
      </button>
      {open && <nav aria-label={copy("studio.shortcuts")}>
        {bar.shortcuts.map(key => <a key={key} href={"/"+key} onClick={() => setOpen(false)}>{shortcutName(key)}</a>)}
      </nav>}
    </div>
  );
}

const styleLabel = id => copy(`studio.${id}`);
export function DesignSelect({ title, value, options, onChange, name = styleLabel, disabled }) {
  return (
    <label className="tw-choice">
      <span>{title}</span>
      <select value={value} onChange={e => onChange(e.target.value)}>
        {options.map(option => (
          <option key={option} value={option} disabled={disabled?.(option)}>{name(option)}</option>
        ))}
      </select>
    </label>
  );
}

export function MenuControls({ part, change }) {
  const {items,icon,shortcuts} = part;
  return (
    <>
      <div className="tw-pair">
        {[0,1].map(i => (
          <DesignSelect key={i} title={copy(i === 0 ? "studio.slotOne" : "studio.slotTwo")} value={items[i]}
            options={BAR_METRICS} name={metric => copy(metrics[metric])}
            disabled={key => key === "none" ? icon === "none" && items[1-i] === "none" : items[1-i] === key}
            onChange={key => change({ items:items.map((current,index) => index === i ? key : current) })} />
        ))}
      </div>
      <div className="tw-pair">
        <DesignSelect title={copy("settings.menubar.iconStyle")} value={icon} options={BAR_ICONS}
          name={key => copy(`settings.menubar.iconStyle.${key}`)}
          disabled={key => key === "none" && items.every(item => item === "none")} onChange={icon => change({icon})} />
        <DesignSelect title={copy("studio.layout")} value={part.layout} options={BAR_LAYOUTS} onChange={layout => change({layout})} />
      </div>
      <div className="tw-pair">
        <DesignSelect title={copy("studio.skin")} value={part.skin} options={SKINS} name={key => copy(`studio.finish.${key}`)} onChange={skin => change({skin})} />
        <DesignSelect title={copy("studio.shape")} value={part.shape} options={BAR_SHAPES} onChange={shape => change({shape})} />
      </div>
      {part.layout === "inline" && !items.includes("none") &&
        <DesignSelect title={copy("studio.divider")} value={part.divider} options={BAR_DIVIDERS} onChange={divider => change({divider})} />}
      <fieldset className="tt-menu-picks">
        <legend>{copy("studio.picks")}</legend>
        <div>
          {SHORTCUTS.map(key => {
            const checked = shortcuts.includes(key);
            return (
              <button key={key} aria-pressed={checked} type="button" disabled={checked ? shortcuts.length === 1 : shortcuts.length >= 4}
                onClick={() => change({ shortcuts:checked ? shortcuts.filter(id => id !== key) : [...shortcuts,key] })}>
                {checked && <span>{shortcuts.indexOf(key)+1}</span>}{shortcutName(key)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <p className="tt-menu-note">{copy("studio.sourceNote")}</p>
    </>
  );
}
