#!/usr/bin/env node
// Regenerate just the upstream sidebar view. The community shell, feature
// visibility, URLs, update source and saved ordering belong to this fork.
// Run from a checkout: node scripts/sync-official-sidebar.cjs [origin/main] [--check]
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const ref = process.argv.slice(2).find(arg => !arg.startsWith("-")) || "origin/main";
const git = (...args) => execFileSync("git", args, { cwd: __dirname, encoding: "utf8" }).trim();
const commit = git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}");
const source = git("show", commit + ":dashboard/src/ui/components/Sidebar.jsx").replace(/\r\n/g, "\n");
const dest = path.join(__dirname, "../dashboard/src/ui/components/OfficialSidebar.jsx");
function slice(from, to) {
  const start = source.indexOf(from), end = source.indexOf(to, start + from.length);
  if (start < 0 || end < 0) throw new Error("Review new upstream sidebar structure at " + from);
  return source.slice(start, end).trimEnd();
}
function replaceOnce(text, from, to) {
  if (text.split(from).length !== 2) throw new Error("Review upstream adapter at " + from);
  return text.replace(from, () => to);
}
const parts = [
  "// Generated from xiufengsun/TokenTracker " + commit + " (MIT).",
  "// See desktop/scripts/sync-official-sidebar.cjs for the local integration points.",
  'import React, { useEffect, useRef, useState } from "react";',
  'import { Link, useLocation } from "react-router-dom";',
  'import { Monitor, Moon, PanelLeft, Sun, X } from "lucide-react";',
  'import { InsforgeUserHeaderControls } from "../../components/InsforgeUserHeaderControls.jsx";',
  'import { githubStarPresentation, useGithubStar } from "../../hooks/useGithubStar.js";',
  'import { useTheme } from "../../hooks/useTheme.js";',
  'import { copy } from "../../lib/copy";',
  'import { cn } from "../../lib/cn";',
  'import { RELEASE_REPO } from "../../lib/release-repo";',
  'import { useGlass } from "../foundation/AppearanceProvider.jsx";',
  'import { Control, GLASS_GROUP_TINT, NavigationTab, NavigationTabs } from "./GlassControls.jsx";',
  'import { isActive, useNavGroups, useRadarSignalCount, UpdatesPill as SidebarUpdatePill } from "./Sidebar.jsx";',
  "",
  slice("function NavGroupLabel(", "/**\n * Tertiary icon button"),
  "",
  replaceOnce(slice("function StarPill(", "/**\n * SidebarBody"), 'repo = "xiufengsun/TokenTracker"', 'repo = RELEASE_REPO'),
  "",
];
let body = slice("function SidebarBody(", "/**\n * Desktop Sidebar");
body = replaceOnce(body, slice("  // Re-compute copy() via getNavGroups", "  return (\n    <>\n      {/* Keep navigation"), "  const navGroups = useNavGroups();\n  const radarSignalCount = useRadarSignalCount();");
body = replaceOnce(body, slice("                  // Widgets is a macOS-only", "                  .map((item) =>"), "").replace("{group.items\n\n", "{group.items\n");
body = replaceOnce(body, "isActive(pathname, item.to)", "isActive(pathname, location.search, item)");
parts.push("export " + body, "");
const result = parts.join("\n").replace(/[ \t]+\n/g, "\n");
if (process.argv.includes("--check")) {
  if (fs.readFileSync(dest, "utf8").replace(/\r\n/g, "\n") !== result) {
    throw new Error("OfficialSidebar.jsx differs from the requested upstream revision.");
  }
} else fs.writeFileSync(dest, result);
console.log("OfficialSidebar.jsx " + commit);
