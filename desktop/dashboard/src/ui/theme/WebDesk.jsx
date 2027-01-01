import React, { useEffect, useState } from "react";
import { ArrowLeftRight, ChevronDown, ChevronUp, Settings2, X } from "lucide-react";
import { copy } from "../../lib/copy";
import { readDesk, pinDesk, unpinPart, watchDesk } from "./web-desk";
import { RunningWidget } from "./RunningWidget.jsx";
import { PackCompanion } from "./PortableParts.jsx";
import { PinnedBar } from "./MenuBar.jsx";
import "./web-desk.css";

export default function WebDesk() {
  const [desk, setDesk] = useState(readDesk);
  const [minimized, setMinimized] = useState(false);
  const [left, setLeft] = useState(false);
  const [managing,setManaging] = useState(false);
  useEffect(() => watchDesk(next => { setDesk(next); setMinimized(false); setManaging(false); }), []);
  if (!desk) return null;
  const parts = ["menubar","widget","pet"].filter(name => desk[name]);
  const { widget, pet, menubar } = desk;
  return (
    <aside className="tt-web-desk" aria-label={copy("studio.desk")} data-side={left ? "left" : "right"}>
      <div className="tt-desk-row">
        {!minimized && parts.length !== 1 && (
          <button type="button" title={copy("studio.manage")} aria-label={copy("studio.manage")}
            aria-expanded={managing} onClick={() => setManaging(!managing)}><Settings2 size={14} /></button>
        )}
        <button type="button" title={copy("studio.flip")} aria-label={copy("studio.flip")} onClick={() => setLeft(!left)}>
          <ArrowLeftRight size={14} />
        </button>
        <button type="button" aria-label={copy(minimized ? "studio.restore" : "studio.collapse")}
          aria-expanded={!minimized} onClick={() => setMinimized(!minimized)}>
          {minimized ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        <button type="button" title={copy("studio.unpin")} aria-label={copy("studio.unpin")} onClick={() => pinDesk(null)}><X size={15} /></button>
      </div>
      {managing && !minimized && (
        <div className="tt-desk-manage">
          {parts.map(name => (
            <button type="button" key={name} onClick={() => unpinPart(desk,name)}>
              {copy("studio.detach",{ part:copy(`studio.${name}`) })}<X size={13} />
            </button>
          ))}
        </div>
      )}
      <div hidden={minimized}>
        {menubar && <PinnedBar key={JSON.stringify(menubar)} bar={menubar} pet={pet} />}
        {pet && <div className="tt-desk-pet"><PackCompanion pet={pet} size={{ small:48,medium:70,large:96 }[pet.size]} /></div>}
        {widget && <RunningWidget key={JSON.stringify(widget)} widget={widget} />}
      </div>
    </aside>
  );
}
