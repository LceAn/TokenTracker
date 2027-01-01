import React, { useLayoutEffect, useRef } from "react";
import { ChevronDown, ChevronRight, Cloud, Coins, Database, FlaskConical, Gauge, Globe, Info, Monitor, Palette, UserRound } from "lucide-react";
import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import { AboutSection } from "../components/settings/AboutSection.jsx";
import { AccountSection } from "../components/settings/AccountSection.jsx";
import { CloudSection } from "../components/settings/CloudSection.jsx";
import { ModelPricesPage } from "../components/settings/ModelPricesPage.jsx";
import { useAccountProfileSettings } from "../components/settings/useAccountProfileSettings.js";
import { AppearanceSection } from "../components/settings/AppearanceSection.jsx";
import { LabsSection } from "../components/settings/LabsSection.jsx";
import { LimitsSection } from "../components/settings/LimitsSection.jsx";
import { MenuBarSection, NativeAppFooter } from "../components/settings/MenuBarSection.jsx";
import { NetworkSection } from "../components/settings/NetworkSection.jsx";
import { LocalDataSection } from "../components/settings/LocalDataSection.jsx";
import { isLocalDashboardHost } from "../lib/host-mode";
import { useNativeSettings } from "../hooks/use-native-settings.js";
import { useProxySettings } from "../hooks/use-proxy-settings.js";
import { SettingsSearch } from "../components/settings/SettingsSearch.jsx";
import { useInstanceSettings } from "../hooks/use-instance-settings.js";
import { copy } from "../lib/copy";
import { NavigationTab, NavigationTabs } from "../ui/components/GlassControls.jsx";
import { GlassScope } from "../ui/foundation/AppearanceProvider.jsx";
import "./settings.css";

const SETTINGS_SECTION_IDS = {
  APPEARANCE: "appearance",
  NATIVE_APP: "native-app",
  NETWORK: "network",
  LOCAL_DATA: "local-data",
  ABOUT: "about",
  ACCOUNT: "account",
  CLOUD: "cloud",
  LIMITS: "limits",
  PRICES: "prices",
  LABS: "labs",
};

// The cloud service was a page of the account section from 2.2.1 to 2.2.4,
// and its pages were named there. These are those names beside the ones the
// cloud section's pages have now, which is where such an address leads.
const CLOUD_PAGES_THEN = { cloud: "account", "cloud-server": "server", "cloud-tools": "tools" };
const CLOUD_PAGE_NOW = { server: "server", account: "account", tools: "tools" };
// The page the cloud section opens on where it has a server page; the
// address leaves it out.
const CLOUD_FIRST_PAGE = "server";

export function SettingsPage() {
  const [searchParams] = useSearchParams();
  const section = searchParams.get("section");
  const view = searchParams.get("view");
  if (section === SETTINGS_SECTION_IDS.CLOUD || section === SETTINGS_SECTION_IDS.ACCOUNT) {
    // An address of the account section naming one of Cloud's pages, or of
    // the cloud section under a name its page no longer has.
    const page = section === SETTINGS_SECTION_IDS.ACCOUNT ? CLOUD_PAGES_THEN[view] : CLOUD_PAGE_NOW[view] ? null : CLOUD_PAGES_THEN[view];
    if (page) {
      const next = new URLSearchParams();
      next.set("section", SETTINGS_SECTION_IDS.CLOUD);
      if (page !== CLOUD_FIRST_PAGE) next.set("view", page);
      for (const [key, value] of searchParams) {
        if (key !== "section" && key !== "view") next.append(key, value);
      }
      return <Navigate to={`/settings?${next}`} replace />;
    }
  }
  return <SettingsSections />;
}

// The glass tablist already handles these keys. Classic controls render
// as ordinary buttons and must remain reachable through Tab as well.
function moveCategory(event) {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
      event.nativeEvent.isComposing) return;
  const links = [...event.currentTarget.querySelectorAll(".tt-settings-link")];
  const from = links.indexOf(event.target);
  if (from < 0) return;
  let next;
  switch (event.key) {
    case "Home": next = 0; break;
    case "End": next = links.length - 1; break;
    case "ArrowDown": next = (from + 1) % links.length; break;
    case "ArrowUp": next = (from + links.length - 1) % links.length; break;
    default: return;
  }
  event.preventDefault();
  if (from === next) return;
  links[next].focus();
  links[next].click();
}

function revealSetting(panel, match) {
  panel.focus({ preventScroll: true });
  let found;
  let observer;
  let timer;
  let temporaryTabIndex = false;
  const stop = () => {
    observer?.disconnect();
    clearTimeout(timer);
    document.removeEventListener("pointerdown", stop, true);
    document.removeEventListener("keydown", stop, true);
    found?.removeAttribute("data-settings-found");
    if (temporaryTabIndex) found.removeAttribute("tabindex");
  };
  const locate = () => {
    found = [...panel.querySelectorAll("[data-settings-label]")]
      .find((node) => node.dataset.settingsLabel === match && !node.closest("[hidden]"));
    // Manual proxy fields are conditional. When hidden, show how to
    // enable them without changing the active connection or its draft.
    if (!found && panel.dataset.settingsPanel === SETTINGS_SECTION_IDS.NETWORK) {
      found = panel.querySelector(".tt-settings-proxy .tt-settings-row");
    }
    if (!found) return;
    observer?.disconnect();
    clearTimeout(timer);
    found.setAttribute("data-settings-found", "");
    const card = found.classList.contains("tt-settings-card");
    found.scrollIntoView?.({ block: card ? "start" : "center" });
    const control = !card && (
      found.querySelector('button:is([aria-checked="true"], [aria-pressed="true"]):not(:disabled)') ||
      found.querySelector('input:not([type="hidden"], [type="file"], :disabled), button:not(:disabled), select:not(:disabled)')
    );
    if (!control && !found.hasAttribute("tabindex")) {
      temporaryTabIndex = true;
      found.tabIndex = -1;
    }
    (control || found).focus({ preventScroll: true });
    timer = setTimeout(stop, 2200);
  };
  locate();
  if (!found) {
    observer = new MutationObserver(locate);
    observer.observe(panel, { childList: true, subtree: true });
    timer = setTimeout(stop, 2500);
  }
  document.addEventListener("pointerdown", stop, true);
  document.addEventListener("keydown", stop, true);
  return stop;
}

function SettingsSections() {
  const page = useRef(null);
  const pendingMatch = useRef(null);
  const { key: navigationKey } = useLocation();
  const accountSettings = useAccountProfileSettings();
  const native = useNativeSettings();
  const instance = useInstanceSettings();
  const proxySettings = useProxySettings();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get("section");
  const local = isLocalDashboardHost();
  const ids = SETTINGS_SECTION_IDS;

  // The rail, compact picker and search share one list of available destinations.
  const groups = [
    {
      label: copy("settings.nav.group.general"),
      sections: [
        { id: ids.APPEARANCE, label: copy("settings.section.appearance"), Icon: Palette, content: <AppearanceSection /> },
        native.available && {
          id: ids.NATIVE_APP, label: copy("settings.section.menubar"), Icon: Monitor,
          content: <MenuBarSection onOpenUpdates={() => selectSection(ids.ABOUT, "updates", copy("settings.menubar.updates"))} />,
        },
      ],
    },
    {
      label: copy("settings.nav.group.usage"),
      sections: [
        { id: ids.LIMITS, label: copy("settings.section.limits"), Icon: Gauge, content: <LimitsSection active={requested === ids.LIMITS} /> },
        { id: ids.PRICES, label: copy("settings.section.prices"), Icon: Coins, content: <ModelPricesPage active={requested === ids.PRICES} /> },
        local && { id: ids.LOCAL_DATA, label: copy("settings.local_data.title"), Icon: Database, content: <LocalDataSection active={requested === ids.LOCAL_DATA} /> },
      ],
    },
    {
      label: copy("settings.nav.group.account"),
      sections: [
        { id: ids.ACCOUNT, label: copy("settings.section.account"), Icon: UserRound, content: <AccountSection settings={accountSettings} /> },
        { id: ids.CLOUD, label: copy("settings.section.cloud"), Icon: Cloud, content: <CloudSection settings={accountSettings} active={requested === ids.CLOUD} instance={instance} /> },
        proxySettings.available && { id: ids.NETWORK, label: copy("settings.section.network"), Icon: Globe, content: <NetworkSection proxySettings={proxySettings} /> },
      ],
    },
    {
      label: copy("settings.nav.group.other"),
      sections: [
        { id: ids.LABS, label: copy("settings.section.labs"), Icon: FlaskConical, content: <LabsSection /> },
        { id: ids.ABOUT, label: copy("settings.section.about"), Icon: Info, content: <AboutSection active={requested === ids.ABOUT} /> },
      ],
    },
  ].map((group) => ({ ...group, sections: group.sections.filter(Boolean) }));
  const sections = groups.flatMap((group) => group.sections);
  const current = sections.find(({ id }) => id === requested) || sections[0];
  const CurrentIcon = current.Icon;
  const view = searchParams.get("view");

  useLayoutEffect(() => {
    const root = page.current;
    const scroller = root.closest("#app-main-content");
    if (!scroller) return;
    const header = root.querySelector(".tt-settings-header");
    const measure = () => root.style.setProperty("--settings-bar", header.offsetHeight + "px");
    const onScroll = () => root.toggleAttribute("data-scrolled", scroller.scrollTop > 2);
    measure();
    onScroll();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(header);
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
  }, []);

  // Run after the router commits, including a repeat search in the same
  // view. Deferred rows may appear a little later than the section itself.
  useLayoutEffect(() => {
    const root = page.current;
    const scroller = root.closest("#app-main-content");
    if (scroller) scroller.scrollTop = 0;
    const match = pendingMatch.current;
    pendingMatch.current = null;
    if (!match) return;
    const panel = root.querySelector("[data-settings-panel]:not([hidden])");
    if (!panel) return;
    return revealSetting(panel, match);
  }, [navigationKey, current.id, view]);

  function selectSection(id, view, match) {
    const next = new URLSearchParams(searchParams);
    if (id === ids.APPEARANCE) next.delete("section");
    else next.set("section", id);
    if (view) next.set("view", view);
    else next.delete("view");
    pendingMatch.current = match || null;
    setSearchParams(next, { replace: true });
  }

  const title = copy("settings.page.title");
  return (
    <main ref={page} className="tt-preferences mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pb-10 font-oai text-oai-black antialiased sm:px-6 dark:text-oai-white">
      <div className="tt-settings-header flex items-center justify-between gap-4">
        <div className="tt-settings-location">
          <h1 className="font-semibold tracking-tight">{title}</h1>
          <ChevronRight size={16} aria-hidden />
          <span aria-hidden="true" className="truncate text-sm font-medium">{current.label}</span>
        </div>
        <div className="tt-settings-picker relative items-center gap-2 rounded-xl border border-oai-gray-200 bg-white/70 px-3 text-sm font-medium dark:border-oai-gray-700 dark:bg-oai-gray-900/80">
          <CurrentIcon size={17} className="shrink-0 text-oai-brand-600" aria-hidden />
          <span className="truncate">{current.label}</span>
          <ChevronDown size={16} className="ml-auto shrink-0" aria-hidden />
          <select value={current.id} aria-label={copy("settings.nav.choose")} onChange={(event) => selectSection(event.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
            {groups.map(({ label, sections: items }) => (
              <optgroup key={label} label={label}>
                {items.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <SettingsSearch sections={sections} onSelect={selectSection} native={native}
          signedIn={accountSettings.signedIn} showCloudSync={accountSettings.showLocalCloudSync}
          hasServer={instance.available} local={local} />
      </div>

      <div className="tt-settings-sections grid min-w-0">
        <aside className="min-w-0">
          <nav aria-label={title} className="tt-settings-nav" onKeyDown={moveCategory}>
            <NavigationTabs value={current.id} label={title}>
              {groups.map(({ label, sections: items }) => (
                <div className="tt-settings-group" key={label}>
                  <div className="tt-settings-group-name text-xs font-medium text-oai-gray-500 dark:text-oai-gray-400">{label}</div>
                  {items.map(({ id, label: name, Icon }) => (
                    <NavigationTab
                      active={current.id === id}
                      key={id}
                      id={`settings-nav-${id}`}
                      type="button"
                      aria-current={current.id === id ? "page" : undefined}
                      aria-controls={`settings-panel-${id}`}
                      onClick={() => selectSection(id)}
                      className="tt-settings-link flex w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-oai-gray-700 transition-colors hover:bg-oai-gray-100 focus-visible:outline-oai-brand-500 dark:text-oai-gray-300 dark:hover:bg-oai-gray-800"
                    >
                      <span className="tt-settings-glyph" aria-hidden="true">
                        <Icon size={16} strokeWidth={1.9} />
                      </span>
                      <span>{name}</span>
                    </NavigationTab>
                  ))}
                </div>
              ))}
            </NavigationTabs>
          </nav>
        </aside>

        <div className="min-w-0">
          {sections.map(({ id, label, content }) => (
            <section
              key={id}
              id={`settings-panel-${id}`}
              aria-labelledby={`settings-nav-${id}`}
              aria-label={label}
              data-settings-panel={id}
              tabIndex={-1}
              className={id === ids.CLOUD ? "tt-cloud-settings outline-none" : "outline-none"}
              hidden={current.id !== id}
            >
              <GlassScope active={current.id === id}>{content}</GlassScope>
            </section>
          ))}
          <NativeAppFooter />
        </div>
      </div>
    </main>
  );
}
