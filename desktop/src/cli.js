// A command's module is loaded when that command runs. The dashboard's server
// has no use for the installer's or the status command's code, and on a slow
// disk every module counts towards the time before the dashboard answers.
const commands = {
  serve: () => require("./commands/serve").cmdServe,
  init: () => require("./commands/init").cmdInit,
  sync: () => require("./commands/sync").cmdSync,
  status: () => require("./commands/status").cmdStatus,
  diagnostics: () => require("./commands/diagnostics").cmdDiagnostics,
  doctor: () => require("./commands/doctor").cmdDoctor,
  uninstall: () => require("./commands/uninstall").cmdUninstall,
  "device-login": () => require("./commands/device-login").cmdDeviceLogin,
  wrapped: () => require("./commands/wrapped").cmdWrapped,
  sessions: () => require("./commands/sessions").cmdSessions,
  "ollama-proxy": () => require("./commands/ollama-proxy").cmdOllamaProxy,
};

async function run(argv) {
  // Best-effort Sentry init (no-op without DSN / when telemetry opted out).
  try {
    const { initSentry } = require("./lib/sentry");
    const { resolveTrackerPaths } = require("./lib/tracker-paths");
    const { trackerDir } = await resolveTrackerPaths().catch(() => ({ trackerDir: null }));
    await initSentry({ trackerDir });
  } catch {
    /* never block CLI startup on telemetry */
  }

  const [command, ...rest] = argv;

  // No args → launch dashboard
  if (!command) {
    await commands.serve()(argv);
    return;
  }

  if (command === "-h" || command === "--help") {
    printHelp();
    return;
  }

  if (command === "-v" || command === "--version") {
    const { productVersion } = require("./lib/product-version");
    console.log(`v${productVersion()}`);
    return;
  }

  if (!Object.hasOwn(commands, command)) {
    throw new Error(`Unknown command: ${command}`);
  }
  await commands[command]()(rest);
}

function printHelp() {
  // All aliases run the same bundled command.
  process.stdout.write(
    [
      "DuneTally CLI",
      "",
      "Usage:",
      "  dunetally                                                Open local dashboard",
      "  dunetally -v, --version                                  Show version info",
      "  dunetally [--debug] serve [--port 7680] [--no-open] [--no-sync] [--local-host <host>]",
      "  dunetally [--debug] init [--yes] [--dry-run] [--no-open] [--link-code <code>]",
      "  dunetally [--debug] sync [--auto] [--drain] [--from-openclaw]",
      "  dunetally [--debug] status [--probe-keychain] [--probe-keychain-details]",
      "  dunetally [--debug] diagnostics [--out diagnostics.json]",
      "  dunetally [--debug] doctor [--json] [--out doctor.json] [--base-url <url>]",
      "  dunetally [--debug] uninstall [--purge]",
      "  dunetally [--debug] device-login [--json] [--base-url <url>]",
      "  dunetally [--debug] wrapped [--year 2026] [--account | --local] [--json | --html [--out file.html] [--open] [--handle name] [--lang en|zh|zh-CN|zh-TW|ja|ko|de|fr] [--utc]]",
      "  dunetally ollama-proxy [enable|disable|status]   Count Ollama tokens via a local proxy",
      "  dunetally sessions [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--format json|csv] [--out file] [--refresh] [--no-git]",
      "",
      "Notes:",
      "  - init: consent first, local setup next, browser sign-in last.",
      "  - --yes skips the consent menu (non-interactive safe).",
      "  - --dry-run previews changes without writing files.",
      "  - optional: --link-code <code> skips browser login when provided by Dashboard.",
      "  - Every Code notify installs when ~/.code/config.toml exists.",
      "  - OpenClaw session plugin auto-links when OpenClaw is installed (requires hooks.allowConversationAccess enabled + gateway restart).",
      "  - auto sync waits for a device token.",
      "  - optional: --dashboard-url for hosted landing.",
      "  - sync parses ~/.codex/sessions/**/rollout-*.jsonl and ~/.code/sessions/**/rollout-*.jsonl, then uploads token deltas.",
      "  - --from-openclaw marks sync runs triggered by the OpenClaw session plugin.",
      "  - --debug shows original backend errors.",
      "  - device-login pairs a headless CLI / SSH session with a browser sign-in (15-min code).",
      "  - sessions exports metadata-only Claude/Codex/Grok/ZCode efficiency analytics; no prompt or response text is retained.",
      "",
    ].join("\n"),
  );
}

module.exports = { run };
