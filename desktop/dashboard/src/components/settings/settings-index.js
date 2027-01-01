import { copy } from "../../lib/copy";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";

// Index the translated names of settings, never the values entered by the user.
// A blank view opens the section's default, just like a click in the rail.
function destinations({ native, local, hasServer, signedIn, showCloudSync }) {
  const windows = isNativeWindowsApp() || native.settings?.platform === "windows";
  return {
    appearance: [
      ["", "settings.appearance.view.palette", "settings.theme.built_in", "settings.theme.lockMaterial",
        "settings.appearance.theme.light", "settings.appearance.theme.dark", "settings.appearance.theme.system",
        "settings.theme.accent", "settings.theme.hex", "settings.theme.tone", "settings.theme.custom_title",
        "settings.theme.import", "settings.theme.export", "settings.theme.io_title"],
      ["glass", "settings.appearance.view.glass", "settings.theme.style.title",
        "settings.theme.style.material", "settings.theme.style.standard", "settings.theme.look.radius", "settings.theme.look.restore",
        "settings.appearance.glass.label", "settings.theme.look.surfaces",
          "settings.theme.look.backdrop", "settings.theme.look.backdrop_dunes", "settings.theme.look.backdrop_aurora",
          "settings.theme.look.backdrop_image", "settings.theme.look.backdrop_none", "settings.theme.look.transparency", "settings.theme.look.blur",
          "settings.theme.look.liquid"],
      ["usage", "settings.appearance.view.usage", "settings.cards.title",
        "settings.usage.layout", "settings.usage.toolbar", "settings.usage.classic", "usage.overview.tablist_aria",
        "settings.usage.density", "settings.usage.standard", "settings.usage.compact", "settings.usage.list",
        "settings.cards.identity", "settings.cards.logo", "settings.cards.iconsOnly", "settings.cards.name",
        "settings.cards.size", "settings.cards.share", "settings.cards.tokens", "settings.cards.cost", "settings.cards.bar",
        "settings.appearance.overview_period.label"],
      ["theme", "settings.appearance.view.theme", "settings.appearance.language.label", "settings.appearance.currency.label",
        "settings.appearance.token_format.label", "settings.appearance.token_unit.label",
        "settings.appearance.token_grouping.label"],
      ["sidebar", "settings.appearance.view.sidebar", "settings.appearance.sidebar.label",
        "settings.appearance.sidebar_layout.label", "settings.appearance.sidebar.items", "settings.appearance.sidebar.reset",
        "settings.appearance.sidebar_layout.community", "settings.appearance.sidebar_layout.communityV1",
        "settings.appearance.sidebar_layout.official", "settings.sidebar.rail", "settings.sidebar.focus",
        "settings.sidebar.grid", "settings.sidebar.icons"],
      native.available && !windows && ["alerts", "settings.appearance.view.alerts",
        "settings.menubar.toastOnReset", "settings.menubar.confettiOnReset"],
    ],
    "native-app": [["", null,
      !windows && "settings.menubar.appearance",
      (native.settings?.launchAtLoginSupported ?? !windows) && "settings.menubar.launchAtLogin",
      native.settings?.launchSilentlySupported !== false && "settings.menubar.silentStart",
      native.settings?.quitOnCloseSupported === true && "settings.menubar.quitOnClose"]],
    limits: [
      ["", "settings.limits.view.display", "limits.settings.display_mode_label",
        "settings.limits.showSubscriptions", "limits.settings.hideUnconnected"],
      local && ["custom", "settings.limits.view.custom"],
      ["providers", "settings.limits.providers", "settings.limits.filter.query", "limits.settings.bulk_visibility"],
    ],
    prices: [
      ["", "settings.prices.view.table", "settings.prices.title", "settings.prices.search"],
      local && ["rules", "settings.prices.rules.title"],
      ["groups", "settings.prices.view.groups", "settings.model_groups.title", "settings.model_groups.pick.search"],
    ],
    "local-data": [["", null, "settings.local_data.import", "settings.local_data.export",
      "settings.local_data.sources", native.available && "settings.menubar.syncNow",
      windows && "settings.local_data.wsl.title"]],
    account: [
      ["", null, !signedIn && "settings.account.signIn"],
      signedIn && ["profile", "settings.account.view.profile"],
    ],
    cloud: [
      hasServer && ["", "settings.cloud.view.server"],
      [hasServer ? "account" : "", "settings.cloud.view.account"],
      ["tools", "settings.cloud.view.tools", showCloudSync && "settings.account.cloudSync"],
    ],
    network: [["", null, "settings.network.mode.label", "settings.network.protocol.label",
      "settings.network.host.label", "settings.network.port.label", "settings.network.test"]],
    labs: [["", null, "settings.labs.qpd.label", "settings.labs.sessions.label",
      native.available && native.settings?.dynamicIslandSupported && "settings.labs.island.label",
      native.available && native.settings?.dynamicIslandSupported && native.settings?.dynamicIslandEnabled &&
        "settings.labs.island_hide_menubar.label"]],
    about: [
      ["", null],
      ["updates", "settings.about.view.updates", native.available && "settings.menubar.updateSettings", "settings.update.enabled.label", "settings.update.auto.label",
        "settings.update.channel.label", "settings.update.interval.label", "settings.update.whatsNew.label",
        "settings.update.source.label", native.available && native.settings?.updateChannelSupported && "settings.menubar.updateChannel",
        native.available && native.settings?.openAfterUpdateSupported && "settings.menubar.openAfterUpdate",
        "settings.menubar.checkUpdates"],
      ["features", "settings.about.view.features"],
      ["pulls", "settings.about.view.pulls"],
      ["roadmap", "settings.about.view.roadmap"],
    ],
  };
}

// An option is searchable in its own words, but the landing point is
// its row. Selecting a search result must never toggle the option.
const rowFor = new Map([
  ["settings.menubar.updates", ["settings.menubar.updateSettings"]],
  ["settings.prices.search", ["settings.prices.title"]],
  ["settings.theme.look_title", ["settings.theme.look.restore"]],
  ["settings.theme.style.title", ["settings.theme.style.standard", "settings.theme.style.material"]],
  ["settings.theme.built_in", ["settings.appearance.theme.light", "settings.appearance.theme.dark", "settings.appearance.theme.system"]],
  ["settings.theme.look.backdrop", ["settings.theme.look.backdrop_dunes", "settings.theme.look.backdrop_aurora",
    "settings.theme.look.backdrop_image", "settings.theme.look.backdrop_none"]],
  ["settings.usage.layout", ["settings.usage.classic", "settings.usage.toolbar", "usage.overview.tablist_aria"]],
  ["settings.cards.identity", ["settings.cards.logo", "settings.cards.name"]],
  ["settings.usage.density", ["settings.usage.standard", "settings.usage.compact", "settings.usage.list"]],
  ["settings.appearance.sidebar_layout.label", ["settings.appearance.sidebar_layout.community",
    "settings.appearance.sidebar_layout.communityV1", "settings.appearance.sidebar_layout.official",
    "settings.sidebar.rail", "settings.sidebar.focus", "settings.sidebar.grid"]],
].flatMap(([row, choices]) => choices.map((choice) => [choice, row])));

// Fold accents in Latin text without removing kana voicing marks.
function normalize(value) {
  return value.normalize("NFKC").toLowerCase().normalize("NFD")
    .replace(/([a-z])[\u0300-\u036f]+/g, "$1").normalize("NFC")
    .replace(/[\s/›>]+/g, " ").trim();
}

function rank(name, path, terms) {
  const leaf = normalize(name).replaceAll(" ", "");
  const query = terms.join("");
  if (leaf === query) return 0;
  if (leaf.startsWith(query)) return 1;
  if (leaf.includes(query)) return 2;
  if (terms.length < 2 || !terms.some((term) => leaf.includes(term))) return -1;
  if (terms.every((term) => leaf.includes(term))) return 3;
  const route = normalize(path).replaceAll(" ", "");
  return terms.every((term) => leaf.includes(term) || route.includes(term)) ? 4 : -1;
}

// Fixed shortcuts, not personal history. Reuse the index so that unavailable
// pages and settings can never leak into this list.
const quickKeys = [
  "settings.appearance.language.label", "settings.theme.look.backdrop", "settings.usage.density",
  "settings.appearance.sidebar.items", "settings.prices.title", "settings.menubar.checkUpdates",
];

export function findSettings(text, sections, availability) {
  const query = normalize(text);
  const quick = !text.trim();
  if (!quick && !query) return [];
  const terms = query.split(" ");
  const pages = destinations(availability);
  const results = [];
  for (const { id, label, Icon } of sections) {
    for (const [view, title, ...keys] of (pages[id] || []).filter(Boolean)) {
      const page = title ? copy(title) : label;
      const names = new Map();
      if (!quick) names.set(page, title);
      for (const key of keys.filter(Boolean)) {
        if (!quick || quickKeys.includes(key)) names.set(copy(key), key);
      }
      if (!quick && !view && !names.has(label)) names.set(label, null);
      for (const [match, key] of names) {
        const target = rowFor.has(key) ? copy(rowFor.get(key)) : match;
        const path = [...new Set([label, page])].filter((item) => item !== match).join(" / ");
        const score = quick ? quickKeys.indexOf(key) : rank(match, path, terms);
        if (score >= 0) results.push({ id, view, Icon, match, path, score, target });
      }
    }
  }
  return results.sort((a, b) => a.score - b.score);
}
