import React, { useState } from "react";
import { ArrowDownLeft, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { copy } from "../../lib/copy";
import { PackPreview } from "../../ui/theme/PackPreview.jsx";
import { creditRemix, selectPart } from "./design-link";

// Original layered landscape. The foreground consists of the actual portable
// components so the selected design is exactly the one the visitor will edit.
function Horizon() {
  return (
    <svg className="tt-horizon" viewBox="0 0 1120 340" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <circle cx="975" cy="105" r="78" fill="var(--sky-sun)" />
      <path d="M0 231Q113 214 203 244T450 205Q526 147 632 181T789 153Q898 18 990 130Q1052 196 1120 140V340H0Z" fill="var(--ridge-far)" />
      <path d="M0 260Q97 205 175 239T399 241Q481 207 522 209C590 208 606 144 706 166S839 233 909 192S1029 111 1120 166V340H0Z" fill="var(--ridge-mid)" />
      <path d="M0 310C195 299 244 333 364 275S525 238 621 202S783 229 879 229S1065 126 1120 203V340H0Z" fill="var(--ridge-near)" />
      <path d="M0 323C163 281 207 323 308 308S514 204 677 266S861 299 972 236S1066 178 1120 182V340H0Z" fill="var(--ridge-front)" />
      <path d="M312 340Q452 230 612 298T868 316L1002 268Q1084 251 1120 233V340Z" fill="var(--ridge-low)" />
      <g fill="none" stroke="var(--sky-line)" opacity=".5">
        {Array.from({length:9},(_,i) => <path key={i} transform={`translate(0 ${i*6})`}
          d="M289 373 C462 206 539 256 656 302 S863 346 962 277 S1096 214 1170 183" />)}
      </g>
      <g fill="var(--sky-spark)">
        {[[523,101,3],[762,35,2],[1049,61,4],[582,66,6],[1010,183,7],[887,77,5],[504,185,4],[1080,147,2]].map(([x,y,k])=>
          <path key={x} transform={`translate(${x} ${y}) scale(${k/6})`} d="M0-7Q.4-.5 6 0Q.4.5 0 7Q-.4.5-6 0Q-.4-.5 0-7"/> )}
      </g>
    </svg>
  );
}

export function MarketHero({ starters, mode, open, part, children }) {
  const [slide,setSlide] = useState(0);
  const featured = ["window-cat", "orbit", "sunset"];
  const current = starters.find(item => item.id === featured[slide]);
  const { pack, id } = current ?? starters[0];
  return (
    <header className="tt-market-hero" data-slide={slide} data-mode={mode}>
      <Horizon />
      <div className="tt-hero-copy">
        <h1>{copy("themes.title")}</h1>
        <p>{copy("themes.lead")}</p>
        {children}
      </div>
      <div className="tt-hero-preview">
        <PackPreview pack={selectPart(pack,part)} mode={mode} />
        <div className="tt-hero-carousel">
          <button type="button" aria-label={copy("studio.previous")} onClick={() => setSlide((slide+featured.length-1)%featured.length)}><ChevronLeft size={17} /></button>
          <button className="tt-open-spotlight" type="button" onClick={() => open(selectPart(pack,part),part?id+"-"+part:id)}>
            <bdi aria-live="polite">{pack.name}</bdi><ArrowDownLeft size={15} />
          </button>
          <button type="button" aria-label={copy("studio.next")} onClick={() => setSlide((slide+1)%featured.length)}><ChevronRight size={17} /></button>
        </div>
      </div>
    </header>
  );
}

export function ReceivedDesign({ pack, mode, open, download }) {
  if (!pack) {
    return <div role="alert" className="tt-invalid-link">{copy("studio.badLink")}</div>;
  }
  return (
    <section className="tt-received">
      <PackPreview pack={pack} mode={mode} />
      <div>
        <p>{copy("studio.received")}</p>
        <h2><bdi>{pack.name}</bdi></h2>
        {pack.author && <p><bdi>{copy("settings.theme.by",{name:pack.author})}</bdi></p>}
        {pack.description && <p><bdi>{pack.description}</bdi></p>}
        {pack.credit && <p><bdi>{copy("market.credit",{name:pack.credit})}</bdi></p>}
        <div className="tw-actions">
          <button className="tw-button tw-primary" type="button" onClick={() => open(creditRemix(pack))}>{copy("market.edit")}<ArrowRight size={15} /></button>
          <button className="tw-button" type="button" onClick={() => download(pack)}>{copy("studio.download")}</button>
        </div>
      </div>
    </section>
  );
}
