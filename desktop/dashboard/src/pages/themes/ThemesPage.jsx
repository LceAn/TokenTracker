import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { readDesignHash } from "./design-link";
import { ThemeGallery } from "./ThemeGallery.jsx";
import { DEFAULT_LAYOUT, PACK_SCHEMA, parsePack } from "../../lib/theme/pack";
import { ArrowUpRight, ChevronDown, Clipboard, ExternalLink, Lock } from "lucide-react";
import { siteUrl } from "../../lib/config";
import { copy } from "../../lib/copy";
import { parseTheme, serializeTheme } from "../../lib/theme/schema";
import { previewOf } from "../../lib/theme/tokens";
import { ISSUES_URL } from "../../lib/release-repo";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { BUILT_IN_THEMES, DEFAULT_PREVIEW } from "../../content/themes/built-ins.js";
import { showToast } from "../../ui/components/Toast.jsx";
import { PublicPageShell } from "../../ui/public/PublicPageShell.jsx";
import { themeName } from "../../ui/theme/ThemePreview.jsx";
import { useThemeSchema } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { useThemeUnlock } from "../../hooks/use-theme-unlock.js";
import { unlockText, unlockOf } from "../../ui/theme/unlock.js";

function ThemeCode({ theme }) {
  const [state, setState] = useState("idle");
  const share = async () => {
    const copied = await safeWriteClipboard(serializeTheme(theme));
    setState(copied ? "copied" : "shown");
    if (copied) showToast({ title: copy("themes.copied"), timeout: 5000 });
  };
  return (
    <>
      <button type="button" onClick={share} className="tw-minor" aria-label={copy("themes.copy")} title={copy("themes.copy")}>
        <Clipboard size={15} />
      </button>
      {state === "shown" && <pre tabIndex={0}>{serializeTheme(theme)}</pre>}
    </>
  );
}

function ColourStrip({ colors }) {
  return (
    <div className="tw-strip" aria-hidden="true">
      {[colors.accent,colors.text,colors.muted,colors.border ?? colors.bg,colors.surface].map((color,i) => (
        <i key={i} style={{ backgroundColor: color }} />
      ))}
    </div>
  );
}

function ThemeShowcase({ open }) {
  const { mode } = useThemeSchema();
  const offered = useMemo(() => BUILT_IN_THEMES.map(source => parseTheme(source).theme).filter(Boolean), []);
  const gate = useThemeUnlock(offered);
  const hasLocked = gate.settled && offered.some(theme => !gate.open(theme));
  function start(theme, name) {
    open(parsePack({ schema: PACK_SCHEMA, name, dashboard: { ...DEFAULT_LAYOUT, theme, look: {} } }));
  }
  return (
    <section className="tw-section" aria-labelledby="tt-built-in">
      <h2 id="tt-built-in">{copy("themes.palette")}</h2>
      <div className="tw-grid tw-library">
        {[null, ...offered].map(theme => {
          const name = theme ? themeName(theme.id, theme.name) : copy("settings.theme.default_name");
          const colors = theme ? previewOf(theme)[mode] : DEFAULT_PREVIEW[mode];
          const unlocked = !theme || gate.open(theme);
          return (
            <article id={theme?.id} key={theme?.id ?? "default"} className="tw-palette">
              <ColourStrip colors={colors} />
              <div className="tw-line">
                <h3>{name}</h3>
                {unlocked && (
                  <button className="tw-minor" type="button" onClick={() => start(theme, name)}>
                    {copy("studio.edit")}<ArrowUpRight size={14} />
                  </button>
                )}
                {unlocked && theme && <ThemeCode theme={theme} />}
              </div>
              {!unlocked && (
                <p className="tw-locked"><Lock size={13} />{gate.settled ? unlockText(unlockOf(theme), { signedIn: gate.signedIn }) : copy("themes.checking")}</p>
              )}
            </article>
          );
        })}
      </div>
      {hasLocked && <p className="tw-hint">{copy("themes.unlock_note")}</p>}
    </section>
  );
}

function WorkshopHelp() {
  return (
    <section aria-labelledby="tt-themes-how" className="tw-section tw-help">
      <h2 id="tt-themes-how">{copy("themes.how.title")}</h2>
      <details>
        <summary>{copy("themes.how.desktop")}<ChevronDown size={17} /></summary>
        <p>{copy("themes.how.body")}</p>
      </details>
      <details>
        <summary>{copy("themes.how.part")}<ChevronDown size={17} /></summary>
        <p>{copy("themes.how.start")}</p>
      </details>
      <details>
        <summary>{copy("themes.how.community")}<ChevronDown size={17} /></summary>
        <p>{copy("themes.how.publish")}</p>
        <a href={ISSUES_URL + "/new/choose"} target="_blank" rel="noopener noreferrer" className="tw-link">
          {copy("themes.share")}<ExternalLink size={13} />
        </a>
      </details>
      <details>
        <summary>{copy("themes.how.files")}<ChevronDown size={17} /></summary>
        <dl className="tw-formats">
          <dt><code>{"tt-pack/v1"}</code></dt><dd>{copy("themes.how.pack")}</dd>
          <dt><code>{"tt-theme/v1"}</code></dt><dd>{copy("themes.how.palette")}</dd>
        </dl>
        <p>{copy("themes.how.unlock")}</p>
        {import.meta.env.VITE_SERVER_VERSION && <a className="tw-link" href="/docs/design.html" target="_blank" rel="noopener noreferrer">
          {copy("market.docs")}<ExternalLink size={14} />
        </a>}
      </details>
    </section>
  );
}

export function ThemesPage() {
  const { search, hash } = useLocation();
  const query = new URLSearchParams(search);
  const raw = Number(query.get("pack"));
  const packId = Number.isInteger(raw) && raw <= 2147483647 && raw > 0 ? raw : undefined;
  const incoming = useMemo(() => readDesignHash(hash), [hash]);
  const pageRef = useRef(null);
  useLayoutEffect(() => {
    const scroller = pageRef.current?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, []);
  return (
    <div ref={pageRef}>
      <PublicPageShell active="themes" share={siteUrl("/themes")} wide>
        <ThemeGallery key={search} initialPart={query.get("part")} incoming={incoming} studio={query.get("studio") === "1"} starter={query.get("starter")} packId={packId}>
          {(open,part) => <>{(!part || part === "dashboard") && <ThemeShowcase open={open} />}<WorkshopHelp /></>}
        </ThemeGallery>
      </PublicPageShell>
    </div>
  );
}
