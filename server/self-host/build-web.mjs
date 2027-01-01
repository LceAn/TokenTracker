// Run in the dashboard directory so Vite resolves its own plugins and config.
// Limit simultaneous reads for large dependency trees on Windows.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
const resolve = createRequire(path.resolve("package.json")).resolve;
const { build } = await import(pathToFileURL(resolve("vite")).href);
const outDir = process.argv[2];
if (!outDir || !path.isAbsolute(outDir)) throw Error("Expected an absolute staging directory");
await build({ build: { outDir, rollupOptions: { maxParallelFileOps: 96 } } });
