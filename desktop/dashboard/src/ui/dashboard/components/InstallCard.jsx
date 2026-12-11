import React, { useState } from "react";
import { motion } from "motion/react";
import { Download } from "lucide-react";
import { copy } from "../../../lib/copy";
import { safeWriteClipboard } from "../../../lib/safe-browser";
import { getInsforgeAnonKey, getInsforgeRemoteUrl, isOfficialInsforgeInstance } from "../../../lib/insforge-config";
import { isLocalDashboardHost } from "../../../lib/host-mode";
import { RELEASES_URL } from "../../../lib/release-repo";

// What the dashboard says while there is nothing to show yet. Upstream's
// card names the official command line package, and following it on this
// fork's servers leaves the account empty for good: that package sends its
// usage to the official cloud. So, on a server that is not the official
// cloud, the card says what works there, the fork's desktop apps or the
// official command line pointed at this server; inside the desktop app it
// says why a computer can be empty. On the official cloud it is upstream's
// card, as it was. DashboardView.jsx hands over to it in place of its own.

const CARD_CLASS = "rounded-xl border border-oai-gray-200 dark:border-oai-gray-800 bg-white dark:bg-oai-gray-900 p-3";
const TITLE_CLASS = "text-xs font-medium text-oai-gray-900 dark:text-oai-gray-100";
const BODY_CLASS = "mt-1 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-300";

// Upstream's card: the official command line package.
function OfficialCard({ prompt, command, copied, onCopy }) {
  return (
    <div className={CARD_CLASS}>
      <div className="text-xs text-oai-gray-500 dark:text-oai-gray-300 mb-1.5">{prompt}</div>
      <motion.button
        onClick={onCopy}
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.99 }}
        className="w-full flex items-center justify-between px-3 py-2 bg-oai-gray-50 dark:bg-oai-gray-800 hover:bg-oai-gray-100 dark:hover:bg-oai-gray-700 rounded-lg transition-colors"
      >
        <code className="text-xs font-mono text-oai-gray-700 dark:text-oai-gray-300">{command}</code>
        <motion.span
          key={copied ? "copied" : "copy"}
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-xs text-oai-brand"
        >
          {copied ? copy("dashboard.install.copied") : copy("dashboard.install.card.copy")}
        </motion.span>
      </motion.button>
    </div>
  );
}

// The lines that point the official command line package at one server, in
// the shell this browser is likely to paste them into.
export function commandForServer(serverUrl, anonKey, windows, initCommand) {
  const line = windows
    ? (name, value) => `$env:${name} = "${value}"`
    : (name, value) => `export ${name}="${value}"`;
  return [
    line("TOKENTRACKER_INSFORGE_BASE_URL", serverUrl),
    line("TOKENTRACKER_INSFORGE_ANON_KEY", anonKey),
    initCommand,
  ].join("\n");
}

function probablyWindows() {
  if (typeof navigator === "undefined") return false;
  return /win/i.test(navigator.userAgentData?.platform || navigator.platform || "");
}

// On this fork's own server: the account fills from a computer, and there
// are two ways to send from one.
function ServerCard() {
  const [copied, setCopied] = useState(false);
  const command = commandForServer(
    getInsforgeRemoteUrl(),
    getInsforgeAnonKey(),
    probablyWindows(),
    copy("dashboard.install.cmd.init"),
  );
  const handleCopy = async () => {
    const didCopy = await safeWriteClipboard(command);
    if (!didCopy) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`${CARD_CLASS} space-y-3`}>
      <div>
        <div className={TITLE_CLASS}>{copy("dashboard.install.card.account_title")}</div>
        <div className={BODY_CLASS}>{copy("dashboard.install.card.account_body")}</div>
      </div>
      <div>
        <div className={TITLE_CLASS}>{copy("dashboard.install.card.desktop_title")}</div>
        <div className={BODY_CLASS}>{copy("dashboard.install.card.desktop_body")}</div>
        <a
          href={RELEASES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-oai-gray-200 dark:border-oai-gray-700 px-3 py-1.5 text-xs font-medium text-oai-gray-700 dark:text-oai-gray-200 no-underline hover:bg-oai-gray-50 dark:hover:bg-oai-gray-800"
        >
          <Download className="h-3.5 w-3.5" aria-hidden />
          {copy("dashboard.install.card.desktop_action")}
        </a>
      </div>
      <div>
        <div className={TITLE_CLASS}>{copy("dashboard.install.card.cli_title")}</div>
        <div className={BODY_CLASS}>{copy("dashboard.install.card.cli_body")}</div>
        <motion.button
          type="button"
          onClick={handleCopy}
          aria-label={copy("dashboard.install.card.cli_aria")}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          className="mt-2 w-full flex items-start justify-between gap-3 px-3 py-2 bg-oai-gray-50 dark:bg-oai-gray-800 hover:bg-oai-gray-100 dark:hover:bg-oai-gray-700 rounded-lg transition-colors text-left"
        >
          <code className="min-w-0 flex-1 break-all whitespace-pre-wrap font-mono text-[11px] leading-5 text-oai-gray-700 dark:text-oai-gray-300">
            {command}
          </code>
          <motion.span
            key={copied ? "copied" : "copy"}
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            className="shrink-0 text-xs text-oai-brand"
          >
            {copied ? copy("dashboard.install.card.copied") : copy("dashboard.install.card.copy")}
          </motion.span>
        </motion.button>
      </div>
    </div>
  );
}

// Inside the desktop app the program is already here: an empty page says
// why a computer can have nothing to show, not what else to install.
function MachineCard() {
  return (
    <div className={CARD_CLASS}>
      <div className={TITLE_CLASS}>{copy("dashboard.install.card.machine_title")}</div>
      <div className={BODY_CLASS}>{copy("dashboard.install.card.machine_body")}</div>
    </div>
  );
}

export function InstallCard(props) {
  if (isLocalDashboardHost()) {
    return <MachineCard />;
  }
  if (isOfficialInsforgeInstance()) {
    return <OfficialCard {...props} />;
  }
  return (
    <ServerCard />
  );
}
