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
    const pkg = require("../package.json");
    console.log(`v${pkg.version}`);
    return;
  }

  if (!Object.hasOwn(commands, command)) {
    throw new Error(`Unknown command: ${command}`);
  }
  await commands[command]()(rest);
}

function printHelp() {
  // Keep this short; npx users want quick guidance.
  process.stdout.write(
    [
      "tokentracker",
      "",
      "Usage:",
      "  npx tokentracker                                         Open local dashboard",
      "  npx tokentracker -v, --version                           Show version info",
      "  npx tokentracker [--debug] serve [--port 7680] [--no-open] [--no-sync] [--local-host <host>]",
      "  npx tokentracker [--debug] init [--yes] [--dry-run] [--no-open] [--link-code <code>]",
      "  npx tokentracker [--debug] sync [--auto] [--drain] [--from-openclaw]",
      "  npx tokentracker [--debug] status [--probe-keychain] [--probe-keychain-details]",
      "  npx tokentracker [--debug] diagnostics [--out diagnostics.json]",
      "  npx tokentracker [--debug] doctor [--json] [--out doctor.json] [--base-url <url>]",
      "  npx tokentracker [--debug] uninstall [--purge]",
      "  npx tokentracker [--debug] device-login [--json] [--base-url <url>]",
      "  npx tokentracker-cli [--debug] wrapped [--year 2026] [--account | --local] [--json | --html [--out file.html] [--open] [--handle name] [--lang en|zh|zh-CN|zh-TW|ja|ko|de|fr] [--utc]]",
      "  npx tokentracker ollama-proxy [enable|disable|status]   Count Ollama tokens via a local proxy",
      "  npx tokentracker sessions [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--format json|csv] [--out file] [--refresh] [--no-git]",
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
